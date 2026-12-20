/**
 * plantoes-agora.ts — os plantões de agora, para o Início do técnico e do
 * administrativo (pedido do Everson em 18/12/2026):
 *  - "De plantão agora": plantões abertos (Ativo ou Encerrando), com o horário
 *    previsto do turno e o horário em que o cuidador abriu;
 *  - "Plantões não iniciados": turnos do plano que começaram há mais de 15
 *    minutos e não têm todos os plantões abertos.
 *
 * O banco entrega, numa chamada (clinica_plantoes_agora, migração
 * 20270129120000 do Cuidado em Dia), os turnos do plano e os registros de
 * plantão dos últimos 2 dias de cada paciente com contrato ativo. As contas
 * usam as MESMAS regras do app (regras/plantao, do submódulo).
 *
 * O turno não diz qual cuidador está escalado. Por isso o plantão não
 * iniciado mostra quem fez aquele turno da última vez, com o WhatsApp
 * (pedido do Everson em 19/12/2026; lista "ultimos" da migração 20270204120000
 * do Cuidado em Dia). Sem essa migração no banco, a coluna fica vazia.
 */
import { chaveDoDia, somarDias } from '@/regras/agenda/dia';
import { turnosEntre, type TurnoBase } from '@/regras/plantao/janela';
import { montarPlantoes, plantaoAberto, plantoesDoTurno, turnoDoPlantao, type Plantao } from '@/regras/plantao/plantoes';
import { lerTelefone, type Telefone } from '@/componentes/ui/telefone';
import { chamar } from '@/servidor/cliente';
import { montarPlano, registroDe, type Registro } from '@/servidor/paciente-clinico';

/** Atraso que já conta (minutos), como no relatório de horas. */
export const TOLERANCIA_DO_PLANTAO_MIN = 15;

export type CuidadorDoPlantao = { id: string; nome: string; telefone: Telefone | null };

export type PlantaoEmAndamento = {
  chave: string;
  contrato: string;
  paciente: string;
  cuidador: CuidadorDoPlantao;
  previsto: Date;
  iniciado: Date;
  /** Minutos depois do previsto (0 quando abriu antes ou no horário). */
  atraso: number;
};

export type PlantaoNaoIniciado = {
  chave: string;
  contrato: string;
  paciente: string;
  previsto: Date;
  atraso: number;
  /** Quantos plantões do turno ainda não foram abertos. */
  faltam: number;
  /** Quem fez esse turno da última vez (outro dia), se houver. */
  ultimoCuidador: CuidadorDoPlantao | null;
};

/** Uma abertura recente de plantão de um turno (lista "ultimos" do banco). */
type UltimaAbertura = { turnoId: string; dia: string; cuidadorId: string; nome: string; quando: string };

export type DadosDosPlantoes = {
  pacientes: { contrato: string; paciente: string; eventos: Registro[] }[];
  telefones: Map<string, Telefone>;
  /** Por contrato: as aberturas mais recentes de cada turno, da mais nova para a mais antiga. */
  ultimos: Map<string, UltimaAbertura[]>;
};

export async function lerPlantoesDaClinica(org: string): Promise<DadosDosPlantoes> {
  const r = (await chamar<Record<string, unknown>>('clinica_plantoes_agora', { p_org: org })) ?? {};
  const porContrato = new Map<string, { contrato: string; paciente: string; eventos: Registro[] }>();
  for (const o of Array.isArray(r.eventos) ? (r.eventos as Record<string, unknown>[]) : []) {
    const contrato = typeof o.contrato === 'string' ? o.contrato : '';
    if (!contrato) continue;
    const p = porContrato.get(contrato) ?? { contrato, paciente: typeof o.paciente === 'string' ? o.paciente : '(sem nome)', eventos: [] };
    p.eventos.push(registroDe(o));
    porContrato.set(contrato, p);
  }
  const telefones = new Map<string, Telefone>();
  for (const [id, t] of Object.entries((r.telefones as Record<string, unknown>) ?? {})) {
    const tel = lerTelefone(t);
    if (tel) telefones.set(id, tel);
  }
  const ultimos = new Map<string, UltimaAbertura[]>();
  const txt = (v: unknown) => (typeof v === 'string' ? v : '');
  for (const o of Array.isArray(r.ultimos) ? (r.ultimos as Record<string, unknown>[]) : []) {
    const contrato = txt(o.contrato);
    const a: UltimaAbertura = { turnoId: txt(o.turno_id), dia: txt(o.dia), cuidadorId: txt(o.autor_id), nome: txt(o.autor) || '(sem nome)', quando: txt(o.ocorrido_em_utc) };
    if (!contrato || !a.turnoId || !a.cuidadorId) continue;
    ultimos.set(contrato, [...(ultimos.get(contrato) ?? []), a]);
  }
  for (const lista of ultimos.values()) lista.sort((a, b) => b.quando.localeCompare(a.quando));
  return { pacientes: [...porContrato.values()], telefones, ultimos };
}

const minutos = (de: Date, ate: Date) => Math.max(0, Math.round((ate.getTime() - de.getTime()) / 60_000));

export function calcularPlantoesAgora(dados: DadosDosPlantoes, agora: Date): { emAndamento: PlantaoEmAndamento[]; naoIniciados: PlantaoNaoIniciado[] } {
  const emAndamento: PlantaoEmAndamento[] = [];
  const naoIniciados: PlantaoNaoIniciado[] = [];
  const hoje = chaveDoDia(agora);
  const cuidador = (p: Plantao, nomes: Map<string, string>): CuidadorDoPlantao => ({
    id: p.cuidadorId,
    nome: nomes.get(p.cuidadorId) ?? '(sem nome)',
    telefone: dados.telefones.get(p.cuidadorId) ?? null,
  });

  for (const d of dados.pacientes) {
    const nomes = new Map(d.eventos.map((e) => [e.autorId, e.autor]));
    const plantoes = montarPlantoes(
      d.eventos.filter((e) => e.tipo.startsWith('plantao_')).map((e) => ({ id: e.id, tipo: e.tipo, autorId: e.autorId, ocorridoEmUtc: e.ocorridoEm, payload: e.payload, pendenteDeSincronizar: false }))
    );

    // De plantão agora: aberto e com o turno ainda valendo (um plantão esquecido aberto há dias não conta).
    for (const p of plantoes.filter(plantaoAberto)) {
      const turno = turnoDoPlantao(p);
      if (turno.fim.getTime() + 6 * 3600_000 < agora.getTime()) continue;
      const iniciado = new Date(p.iniciadoEm);
      emAndamento.push({ chave: `${d.contrato}|${p.id}`, contrato: d.contrato, paciente: d.paciente, cuidador: cuidador(p, nomes), previsto: turno.inicio, iniciado, atraso: minutos(turno.inicio, iniciado) });
    }

    // Não iniciados: turno do plano em andamento, começou há mais de 15 min e falta plantão.
    const plano = montarPlano(d.eventos.filter((e) => e.tipo === 'turno_salvo'));
    const criadoEm = new Map<string, string>();
    for (const e of d.eventos) {
      const id = e.tipo === 'turno_salvo' && typeof e.payload.registro_id === 'string' ? e.payload.registro_id : null;
      if (id && (!criadoEm.get(id) || e.ocorridoEm < criadoEm.get(id)!)) criadoEm.set(id, e.ocorridoEm);
    }
    const turnos: TurnoBase[] = plano.turnos.map((t) => ({ ...t, id: t.registroId, rotulo: t.horaInicio }));
    for (const t of turnosEntre(turnos, somarDias(hoje, -1), hoje)) {
      const limite = t.inicio.getTime() + TOLERANCIA_DO_PLANTAO_MIN * 60_000;
      if (limite > agora.getTime() || agora.getTime() >= t.fim.getTime()) continue;
      const desde = criadoEm.get(t.turno.id);
      if (desde && new Date(desde).getTime() > t.inicio.getTime()) continue; // o turno foi cadastrado depois desse horário
      const abertos = plantoesDoTurno(plantoes, t);
      const faltam = t.turno.qtdCuidadores - abertos.length;
      if (faltam <= 0) continue;
      // Quem fez esse turno da última vez: a abertura mais recente de outro dia, de quem não está neste plantão.
      const jaAbriram = new Set(abertos.map((p) => p.cuidadorId));
      const ultima = (dados.ultimos.get(d.contrato) ?? []).find(
        (a) => a.turnoId === t.turno.id && (!a.dia || a.dia < t.dia) && !jaAbriram.has(a.cuidadorId)
      );
      naoIniciados.push({
        chave: `${d.contrato}|${t.turno.id}|${t.dia}`,
        contrato: d.contrato,
        paciente: d.paciente,
        previsto: t.inicio,
        atraso: minutos(t.inicio, agora),
        faltam,
        ultimoCuidador: ultima ? { id: ultima.cuidadorId, nome: ultima.nome, telefone: dados.telefones.get(ultima.cuidadorId) ?? null } : null,
      });
    }
  }
  emAndamento.sort((a, b) => a.paciente.localeCompare(b.paciente, 'pt-BR') || a.iniciado.getTime() - b.iniciado.getTime());
  naoIniciados.sort((a, b) => b.atraso - a.atraso);
  return { emAndamento, naoIniciados };
}
