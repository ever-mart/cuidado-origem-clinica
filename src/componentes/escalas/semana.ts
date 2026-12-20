/**
 * semana.ts — as contas da tela Escalas para uma semana (segunda a domingo):
 * quem está em cada vaga de cada turno, horas de cada cuidador, conflitos de
 * horário (a mesma pessoa em dois turnos ao mesmo tempo), vagas sem ninguém
 * e trocas. Usa as regras de turno do app (regras/plantao/janela).
 */
import { chaveDoDia, somarDias } from '@/regras/agenda/dia';
import { turnosEntre, type TurnoBase } from '@/regras/plantao/janela';
import { horaParaMinutos } from '@/regras/turnos/horario';
import type { DadosDaEscala, Vaga } from '@/servidor/escalas';
import type { TurnoDoPlano } from '@/servidor/paciente-clinico';

/** A segunda-feira da semana de `data`, deslocada `semanas` para a frente ou para trás. */
export function segundaDaSemana(data: Date, semanas: number): string {
  const hoje = chaveDoDia(data);
  const recuo = (data.getDay() + 6) % 7; // segunda = 0 ... domingo = 6
  return somarDias(hoje, -recuo + semanas * 7);
}

export const diasDaSemana = (segunda: string) => Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));

const dois = (n: number) => String(n).padStart(2, '0');

/** "07:00 às 19:00". */
export function horarioDoTurno(t: Pick<TurnoDoPlano, 'horaInicio' | 'duracaoHoras'>): string {
  const fim = (horaParaMinutos(t.horaInicio) + Math.round(t.duracaoHoras * 60)) % (24 * 60);
  return `${t.horaInicio} às ${dois(Math.floor(fim / 60))}:${dois(fim % 60)}`;
}

/** "07h–19h" (ou "07:30–13:00" quando há minutos), para caber na célula. */
export function horarioCurto(t: Pick<TurnoDoPlano, 'horaInicio' | 'duracaoHoras'>): string {
  const ini = horaParaMinutos(t.horaInicio);
  const fim = (ini + Math.round(t.duracaoHoras * 60)) % (24 * 60);
  const h = (m: number) => (m % 60 === 0 ? `${dois(Math.floor(m / 60))}h` : `${dois(Math.floor(m / 60))}:${dois(m % 60)}`);
  return `${h(ini)}–${h(fim)}`;
}

export const baseDoTurno = (t: TurnoDoPlano): TurnoBase => ({ ...t, id: t.registroId, rotulo: t.horaInicio });

export type Ocupacao = {
  usuarioId: string;
  contrato: string;
  paciente: string;
  turno: TurnoDoPlano;
  dia: string;
  vaga: number;
  inicio: Date;
  fim: Date;
};

export type CelulaDaVaga = Vaga & { vaga: number; conflito: Ocupacao | null };

export type ContasDaSemana = {
  /** `${contrato}|${turnoId}|${dia}` → vagas (só nos dias em que o turno acontece). */
  celulas: Map<string, CelulaDaVaga[]>;
  ocupacoes: Ocupacao[];
  horas: Map<string, number>;
  semCuidador: number;
  conflitos: number;
  trocas: number;
};

export const chaveDaCelula = (contrato: string, turnoId: string, dia: string) => `${contrato}|${turnoId}|${dia}`;

export function contarSemana(dados: DadosDaEscala, dias: string[]): ContasDaSemana {
  const celulas = new Map<string, CelulaDaVaga[]>();
  const ocupacoes: Ocupacao[] = [];
  let semCuidador = 0;
  let trocas = 0;
  for (const p of dados.pacientes) {
    const porId = new Map(p.turnos.map((t) => [t.registroId, t]));
    for (const tn of turnosEntre(p.turnos.map(baseDoTurno), dias[0], dias[6])) {
      const turno = porId.get(tn.turno.id)!;
      const vagas = dados.escala.vagas(p.contrato, turno.registroId, tn.dia, turno.qtdCuidadores).map((v, i) => ({ ...v, vaga: i + 1, conflito: null as Ocupacao | null }));
      for (const v of vagas) {
        if (!v.usuarioId) semCuidador++;
        if (v.trocado) trocas++;
        if (v.usuarioId) ocupacoes.push({ usuarioId: v.usuarioId, contrato: p.contrato, paciente: p.paciente, turno, dia: tn.dia, vaga: v.vaga, inicio: tn.inicio, fim: tn.fim });
      }
      celulas.set(chaveDaCelula(p.contrato, turno.registroId, tn.dia), vagas);
    }
  }
  // Conflitos: a mesma pessoa em dois turnos que se cruzam no tempo.
  let conflitos = 0;
  const porPessoa = new Map<string, Ocupacao[]>();
  for (const o of ocupacoes) porPessoa.set(o.usuarioId, [...(porPessoa.get(o.usuarioId) ?? []), o]);
  const marcar = (o: Ocupacao, outra: Ocupacao) => {
    const v = celulas.get(chaveDaCelula(o.contrato, o.turno.registroId, o.dia))?.[o.vaga - 1];
    if (v && !v.conflito) v.conflito = outra;
  };
  for (const lista of porPessoa.values()) {
    for (let i = 0; i < lista.length; i++)
      for (let j = i + 1; j < lista.length; j++) {
        const a = lista[i];
        const b = lista[j];
        if (a.inicio < b.fim && b.inicio < a.fim) {
          conflitos++;
          marcar(a, b);
          marcar(b, a);
        }
      }
  }
  const horas = new Map<string, number>();
  for (const o of ocupacoes) horas.set(o.usuarioId, (horas.get(o.usuarioId) ?? 0) + o.turno.duracaoHoras);
  return { celulas, ocupacoes, horas, semCuidador, conflitos, trocas };
}

/** Os números do topo da tela, da clínica toda (contrato = null) ou de um paciente. */
export function resumirSemana(contas: ContasDaSemana, contrato: string | null) {
  let semCuidador = 0;
  let conflitos = 0;
  let trocas = 0;
  const cuidadores = new Set<string>();
  for (const [chave, vagas] of contas.celulas) {
    if (contrato && !chave.startsWith(`${contrato}|`)) continue;
    for (const v of vagas) {
      if (!v.usuarioId) semCuidador++;
      else cuidadores.add(v.usuarioId);
      if (v.trocado) trocas++;
      if (v.conflito) conflitos++;
    }
  }
  // Sem filtro, cada conflito é um par de vagas: conta como um, igual a contarSemana.
  return { semCuidador, conflitos: contrato ? conflitos : contas.conflitos, trocas, cuidadores: cuidadores.size };
}

/** Quem já está ocupado (outro turno) no horário de um turno num dia. */
export function ocupadoEm(contas: ContasDaSemana, usuarioId: string, inicio: Date, fim: Date, ignorar: { contrato: string; turnoId: string; dia: string; vaga: number }): Ocupacao | null {
  return (
    contas.ocupacoes.find(
      (o) =>
        o.usuarioId === usuarioId &&
        !(o.contrato === ignorar.contrato && o.turno.registroId === ignorar.turnoId && o.dia === ignorar.dia && o.vaga === ignorar.vaga) &&
        o.inicio < fim &&
        inicio < o.fim
    ) ?? null
  );
}

/** Limite de horas na semana que deixa o número em amarelo (jornada de 44 h). */
export const HORAS_NA_SEMANA = 44;

export const formatarHoras = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')}h`;
