/**
 * escalas.ts — escala de cuidadores por turno (tela Escalas; pedido do
 * Everson em 20/12/2026, protótipo aprovado no mesmo dia).
 *
 * Em linguagem simples:
 *  - escala fixa: para cada turno, dia da semana e vaga, quem cuida. Repete-se
 *    sozinha toda semana;
 *  - troca: para um turno, numa data e vaga, quem cuida (ou ninguém). Passa
 *    na frente da escala fixa só naquele dia.
 *
 * Mudança na escala fixa vale do dia clicado em diante; os dias que já
 * passaram ficam como estavam e não podem mais ser mudados (pedido do Everson
 * em 20/12/2026; migração 20270206120000). Por isso cada linha da escala fixa
 * tem "desde", e para cada data vale a linha mais recente que começou até ela.
 *
 * O banco (migração 20270205120000 do Cuidado em Dia) guarda as duas e confere
 * quem pode mexer: responsável técnico e administrativo. Só o técnico põe na
 * equipe do paciente quem ainda não está nela. Aqui ficam só a leitura e a
 * conta de quem está em cada vaga, que o Início também usa.
 */
import { inicioDoDia } from '@/regras/agenda/dia';
import type { DiaSemana } from '@/regras/turnos/horario';
import { chamar } from '@/servidor/cliente';
import { montarPlano, registroDe, type Registro, type TurnoDoPlano } from '@/servidor/paciente-clinico';

/** usuarioId vazio = "ninguém" a partir de `desde`. */
export type LinhaFixa = { contrato: string; turnoId: string; diaSemana: DiaSemana; vaga: number; usuarioId: string | null; desde: string; nome: string };
/** usuarioId vazio = "ninguém neste dia". */
export type LinhaTroca = { contrato: string; turnoId: string; dia: string; vaga: number; usuarioId: string | null; nome: string | null };

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v));

export function lerFixa(o: Record<string, unknown>): LinhaFixa | null {
  const l = {
    contrato: txt(o.contrato),
    turnoId: txt(o.turno_id),
    diaSemana: num(o.dia_semana) as DiaSemana,
    vaga: num(o.vaga),
    usuarioId: txt(o.usuario_id) || null,
    // Banco antigo (antes da 20270206120000) não manda "desde": vale desde sempre.
    desde: txt(o.desde) || '2000-01-01',
    nome: txt(o.nome),
  };
  return l.contrato && l.turnoId && l.diaSemana >= 0 && l.diaSemana <= 6 && l.vaga >= 1 ? l : null;
}

export function lerTroca(o: Record<string, unknown>): LinhaTroca | null {
  const l = { contrato: txt(o.contrato), turnoId: txt(o.turno_id), dia: txt(o.dia), vaga: num(o.vaga), usuarioId: txt(o.usuario_id) || null, nome: txt(o.nome) || null };
  return l.contrato && l.turnoId && l.dia && l.vaga >= 1 ? l : null;
}

/** Dia da semana de "AAAA-MM-DD" (0 = domingo, como no app). */
export function diaDaSemana(dia: string): DiaSemana {
  return inicioDoDia(dia).getDay() as DiaSemana;
}

export type Vaga = {
  /** Quem cuida nesta vaga neste dia (null = ninguém). */
  usuarioId: string | null;
  /** Quem a escala fixa põe nesta vaga (null = ninguém). */
  fixoId: string | null;
  /** Há troca para este dia (mesmo que igual à fixa). */
  temTroca: boolean;
  /** A troca muda quem cuida (o painel pinta de amarelo). */
  trocado: boolean;
};

/** Índice para achar rápido a escala de um turno num dia. */
export class Escala {
  /** Por vaga, as linhas da escala fixa da mais recente para a mais antiga. */
  private fixa = new Map<string, LinhaFixa[]>();
  private trocas = new Map<string, LinhaTroca>();
  constructor(fixa: LinhaFixa[], trocas: LinhaTroca[]) {
    for (const f of fixa) {
      const k = `${f.contrato}|${f.turnoId}|${f.diaSemana}|${f.vaga}`;
      this.fixa.set(k, [...(this.fixa.get(k) ?? []), f]);
    }
    for (const l of this.fixa.values()) l.sort((a, b) => b.desde.localeCompare(a.desde));
    for (const t of trocas) this.trocas.set(`${t.contrato}|${t.turnoId}|${t.dia}|${t.vaga}`, t);
  }
  vaga(contrato: string, turnoId: string, dia: string, vaga: number): Vaga {
    const f = this.fixa.get(`${contrato}|${turnoId}|${diaDaSemana(dia)}|${vaga}`)?.find((x) => x.desde <= dia) ?? null;
    const t = this.trocas.get(`${contrato}|${turnoId}|${dia}|${vaga}`) ?? null;
    const fixoId = f?.usuarioId ?? null;
    const usuarioId = t ? t.usuarioId : fixoId;
    return { usuarioId, fixoId, temTroca: !!t, trocado: !!t && usuarioId !== fixoId };
  }
  /** As vagas do turno no dia (1..qtd). */
  vagas(contrato: string, turnoId: string, dia: string, qtd: number): Vaga[] {
    return Array.from({ length: Math.max(1, qtd) }, (_, i) => this.vaga(contrato, turnoId, dia, i + 1));
  }
  /** O nome que veio do banco para este cuidador (escala do Início). */
  nome(id: string): string | null {
    for (const l of this.fixa.values()) for (const f of l) if (f.usuarioId === id && f.nome) return f.nome;
    for (const t of this.trocas.values()) if (t.usuarioId === id && t.nome) return t.nome;
    return null;
  }
}

export type PessoaEscalavel = { id: string; nome: string; cuidador: boolean; profissional: boolean; contratos: string[] };
export type PacienteDaEscala = { contrato: string; paciente: string; turnos: TurnoDoPlano[] };

export type DadosDaEscala = {
  podePorNaEquipe: boolean;
  /** Hoje ("AAAA-MM-DD", horário de Brasília): antes dele a escala não muda mais. */
  hoje: string;
  pacientes: PacienteDaEscala[];
  escala: Escala;
  pessoas: PessoaEscalavel[];
  /** Nome de todo mundo que aparece na escala (inclusive quem saiu da clínica). */
  nomes: Map<string, string>;
};

function hojeLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const objetos = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

/** A escala da clínica entre dois dias ("AAAA-MM-DD"), com os turnos ativos de cada paciente. */
export async function lerEscala(org: string, de: string, ate: string): Promise<DadosDaEscala> {
  const r = (await chamar<Record<string, unknown>>('clinica_escala', { p_org: org, p_de: de, p_ate: ate })) ?? {};
  const porContrato = new Map<string, { contrato: string; paciente: string; eventos: Registro[] }>();
  for (const o of objetos(r.turnos)) {
    const contrato = txt(o.contrato);
    if (!contrato) continue;
    const p = porContrato.get(contrato) ?? { contrato, paciente: txt(o.paciente) || '(sem nome)', eventos: [] };
    p.eventos.push(registroDe(o));
    porContrato.set(contrato, p);
  }
  const pacientes = [...porContrato.values()]
    .map((p) => ({ contrato: p.contrato, paciente: p.paciente, turnos: montarPlano(p.eventos).turnos.filter((t) => t.ativo) }))
    .filter((p) => p.turnos.length > 0)
    .sort((a, b) => a.paciente.localeCompare(b.paciente, 'pt-BR'));
  const fixa = objetos(r.fixa).map(lerFixa).filter((x): x is LinhaFixa => x !== null);
  const trocas = objetos(r.trocas).map(lerTroca).filter((x): x is LinhaTroca => x !== null);
  const pessoas = objetos(r.pessoas).map((o) => ({
    id: txt(o.usuario_id),
    nome: txt(o.nome) || '(sem nome)',
    cuidador: o.cuidador === true,
    profissional: o.profissional === true,
    contratos: Array.isArray(o.contratos) ? (o.contratos as unknown[]).map(txt).filter(Boolean) : [],
  }));
  const nomes = new Map<string, string>();
  for (const [id, n] of Object.entries((r.nomes as Record<string, unknown>) ?? {})) nomes.set(id, txt(n) || '(sem nome)');
  for (const p of pessoas) nomes.set(p.id, p.nome);
  return { podePorNaEquipe: r.pode_por_na_equipe === true, hoje: txt(r.hoje) || hojeLocal(), pacientes, escala: new Escala(fixa, trocas), pessoas, nomes };
}

/**
 * Escala (ou tira, com usuario = null) alguém numa vaga.
 * `alcance`: { diaSemana, desde } muda a escala fixa a partir do dia `desde`
 * (os dias antes ficam como estavam); { dia } faz uma troca só naquele dia.
 * Devolve true quando a pessoa entrou agora na equipe do paciente.
 */
export async function escalar(
  contrato: string,
  turnoId: string,
  vaga: number,
  usuario: string | null,
  alcance: { diaSemana: DiaSemana; desde: string } | { dia: string }
): Promise<boolean> {
  const r = await chamar<Record<string, unknown>>('clinica_escalar', {
    p_contrato: contrato,
    p_turno: turnoId,
    p_vaga: vaga,
    p_usuario: usuario,
    p_dia_semana: 'diaSemana' in alcance ? alcance.diaSemana : null,
    p_dia: 'dia' in alcance ? alcance.dia : alcance.desde,
  });
  return r?.entrou_na_equipe === true;
}

/** Apaga as trocas do turno naquele dia (volta a valer a escala fixa). */
export async function voltarEscalaFixa(contrato: string, turnoId: string, dia: string): Promise<void> {
  await chamar('clinica_voltar_escala_fixa', { p_contrato: contrato, p_turno: turnoId, p_dia: dia });
}
