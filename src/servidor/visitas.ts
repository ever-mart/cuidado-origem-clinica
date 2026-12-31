/**
 * visitas.ts — a visita de supervisão no painel (pedido do Everson em
 * 29/12/2026; migração 20270326120000 do Cuidado em Dia).
 *
 * - Roteiro da clínica (Configurações): começa pelo modelo da Nexxiva; quatro
 *   seções fixas; cada vez que salva vira uma versão nova. Quem muda: o RT.
 * - No plano de cuidados de cada paciente: frequência, quem visita, a próxima
 *   visita e os itens só daquele paciente (com o "Sugerir roteiro").
 * - Menu Visitas de supervisão: a agenda da clínica (atrasadas, próximas e feitas).
 * Quem visita registra pelo app Cuidado em Dia, na casa do paciente.
 */
import { chamar, servidor } from '@/servidor/cliente';

export type TipoDeResposta = 'status' | 'simnao' | 'nota' | 'numero' | 'texto' | 'foto';

export const NOMES_DOS_TIPOS: Record<TipoDeResposta, string> = {
  status: 'OK, Atenção, Problema',
  simnao: 'Sim ou Não',
  nota: 'Nota de 1 a 5',
  numero: 'Número',
  texto: 'Texto livre',
  foto: 'Foto',
};
export const ORDEM_DOS_TIPOS: TipoDeResposta[] = ['status', 'simnao', 'nota', 'numero', 'texto', 'foto'];

export const SECOES = ['Paciente', 'Casa e ambiente', 'Registros do cuidador', 'Conversa com a família'] as const;

export type ItemDoRoteiro = {
  id: string;
  secao: number;
  texto: string;
  tipo: TipoDeResposta;
  unidade?: string;
  obrigatorio: boolean;
  familia: boolean;
  /** Do modelo da Nexxiva (só no roteiro da clínica). */
  modelo?: boolean;
  /** Por que foi sugerido (só nos itens do paciente). */
  motivo?: string;
  /** Na visita: veio do roteiro da clínica ou é só deste paciente. */
  origem?: 'clinica' | 'paciente';
};

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);

export function lerItens(v: unknown): ItemDoRoteiro[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((o): o is Record<string, unknown> => !!o && typeof o === 'object')
    .map((o) => ({
      id: txt(o.id),
      secao: Math.min(3, Math.max(0, num(o.secao) ?? 0)),
      texto: txt(o.texto),
      tipo: (ORDEM_DOS_TIPOS as string[]).includes(txt(o.tipo)) ? (txt(o.tipo) as TipoDeResposta) : 'status',
      unidade: txt(o.unidade) || undefined,
      obrigatorio: o.obrigatorio === true,
      familia: o.familia === true,
      modelo: o.modelo === true,
      motivo: txt(o.motivo) || undefined,
      origem: o.origem === 'paciente' ? 'paciente' : o.origem === 'clinica' ? 'clinica' : undefined,
    }));
}

/** Para gravar: só os campos que o banco guarda. */
function paraGravar(itens: ItemDoRoteiro[], origem: 'clinica' | 'paciente'): Record<string, unknown>[] {
  return itens.map((i) => ({
    id: i.id,
    secao: i.secao,
    texto: i.texto.trim(),
    tipo: i.tipo,
    ...(i.tipo === 'numero' && i.unidade ? { unidade: i.unidade } : {}),
    obrigatorio: i.obrigatorio,
    familia: i.tipo === 'foto' ? false : i.familia,
    ...(origem === 'clinica' ? { modelo: !!i.modelo } : { motivo: i.motivo ?? '' }),
  }));
}

/** Um identificador novo para item criado no painel. */
export function idNovo(prefixo = 'c'): string {
  return `${prefixo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------------------------------------------------------- roteiro da clínica

export type RoteiroDaClinica = {
  versao: number;
  itens: ItemDoRoteiro[];
  modelo: ItemDoRoteiro[];
  criadoEm: string | null;
  criadoPor: string;
  podeMudar: boolean;
};

function lerRoteiro(o: Record<string, unknown>): RoteiroDaClinica {
  return {
    versao: num(o.versao) ?? 0,
    itens: lerItens(o.itens),
    modelo: lerItens(o.modelo),
    criadoEm: txt(o.criado_em) || null,
    criadoPor: txt(o.criado_por),
    podeMudar: o.pode_mudar === true,
  };
}

export async function roteiroDaClinica(org: string): Promise<RoteiroDaClinica> {
  return lerRoteiro((await chamar<Record<string, unknown>>('clinica_roteiro_visita', { p_org: org })) ?? {});
}

/** Salva como versão nova (igual ao atual: não cria versão). Devolve a versão que vale. */
export async function salvarRoteiroDaClinica(org: string, itens: ItemDoRoteiro[]): Promise<{ versao: number; itens: ItemDoRoteiro[] }> {
  const o = (await chamar<Record<string, unknown>>('clinica_salvar_roteiro_visita', { p_org: org, p_itens: paraGravar(itens, 'clinica') })) ?? {};
  return { versao: num(o.versao) ?? 0, itens: lerItens(o.itens) };
}

// ---------------------------------------------------------------- visita do paciente

export type PessoaQueVisita = { id: string; nome: string; funcao: string };

/** Como as visitas periódicas são contadas (migração 20270327120000). */
export type ModoDaVisita = 'apos_visita' | 'datas_fixas';
/** 'dias': a cada frequenciaDias; 'mensal': todo mês, no mesmo dia (só em datas fixas). */
export type RegraDaVisita = 'dias' | 'mensal';

export type VisitaDoPaciente = {
  frequenciaDias: number | null;
  modo: ModoDaVisita;
  regra: RegraDaVisita;
  /** Primeira data da série (datas fixas). */
  inicio: string | null;
  /** Até quando (datas fixas; null = sem fim). */
  fim: string | null;
  /** A regra em palavras ("Toda semana, desde 01/01/2027"). */
  descricao: string | null;
  /** Hora das visitas da série (HH:MM; migração 20270328120000). */
  hora: string | null;
  visitanteId: string | null;
  itensPaciente: ItemDoRoteiro[];
  roteiroClinica: { versao: number; itens: ItemDoRoteiro[] };
  podeMudar: boolean;
  podeAgendar: boolean;
  visitantes: PessoaQueVisita[];
  proxima: { id: string; data: string; hora: string | null; visitanteId: string | null; visitante: string } | null;
  ultima: { id: string; feitaEm: string; por: string } | null;
};

function lerPessoas(v: unknown): PessoaQueVisita[] {
  return Array.isArray(v) ? v.map((o: Record<string, unknown>) => ({ id: txt(o.id), nome: txt(o.nome), funcao: txt(o.funcao) })) : [];
}

function lerVisitaDoPaciente(o: Record<string, unknown>): VisitaDoPaciente {
  const rc = (o.roteiro_clinica ?? {}) as Record<string, unknown>;
  const px = o.proxima as Record<string, unknown> | null;
  const ul = o.ultima as Record<string, unknown> | null;
  return {
    frequenciaDias: num(o.frequencia_dias),
    modo: o.modo === 'datas_fixas' ? 'datas_fixas' : 'apos_visita',
    regra: o.regra === 'mensal' ? 'mensal' : 'dias',
    inicio: txt(o.inicio) || null,
    fim: txt(o.fim) || null,
    descricao: txt(o.descricao) || null,
    hora: txt(o.hora) || null,
    visitanteId: txt(o.visitante_id) || null,
    itensPaciente: lerItens(o.itens_paciente),
    roteiroClinica: { versao: num(rc.versao) ?? 0, itens: lerItens(rc.itens) },
    podeMudar: o.pode_mudar === true,
    podeAgendar: o.pode_agendar === true,
    visitantes: lerPessoas(o.visitantes),
    proxima: px ? { id: txt(px.id), data: txt(px.data), hora: txt(px.hora) || null, visitanteId: txt(px.visitante_id) || null, visitante: txt(px.visitante) } : null,
    ultima: ul ? { id: txt(ul.id), feitaEm: txt(ul.feita_em), por: txt(ul.por) } : null,
  };
}

export async function visitaDoPaciente(contrato: string): Promise<VisitaDoPaciente> {
  return lerVisitaDoPaciente((await chamar<Record<string, unknown>>('clinica_visita_do_paciente', { p_contrato: contrato })) ?? {});
}

/** frequenciaDias null = parar as visitas periódicas. proxima: AAAA-MM-DD. */
export async function salvarFrequenciaDaVisita(contrato: string, frequenciaDias: number | null, visitante: string | null, proxima: string | null): Promise<VisitaDoPaciente> {
  const o = await chamar<Record<string, unknown>>('clinica_salvar_frequencia_visita', {
    p_contrato: contrato,
    p_frequencia_dias: frequenciaDias,
    p_visitante: visitante,
    p_proxima: proxima,
  });
  return lerVisitaDoPaciente(o ?? {});
}

/**
 * A regra da visita periódica (migração 20270327120000): contando da última
 * visita (inicio = a próxima visita) ou em datas fixas (inicio = a primeira data
 * da série; fim opcional). Gravar pela agenda substitui a regra que havia.
 */
export async function salvarRegraDaVisita(
  contrato: string,
  r: { modo: ModoDaVisita; regra: RegraDaVisita; frequenciaDias: number | null; visitante: string | null; inicio: string | null; fim: string | null; hora: string | null }
): Promise<VisitaDoPaciente> {
  const o = await chamar<Record<string, unknown>>('clinica_salvar_regra_visita', {
    p_contrato: contrato,
    p_modo: r.modo,
    p_regra: r.regra,
    p_frequencia_dias: r.frequenciaDias,
    p_visitante: r.visitante,
    p_inicio: r.inicio,
    p_fim: r.fim,
    p_hora: r.hora,
  });
  return lerVisitaDoPaciente(o ?? {});
}

export async function salvarItensDoPaciente(contrato: string, itens: ItemDoRoteiro[]): Promise<VisitaDoPaciente> {
  const o = await chamar<Record<string, unknown>>('clinica_salvar_itens_visita', { p_contrato: contrato, p_itens: paraGravar(itens, 'paciente') });
  return lerVisitaDoPaciente(o ?? {});
}

// ---------------------------------------------------------------- agenda

export type SituacaoDaVisita = 'agendada' | 'feita' | 'cancelada';

export type VisitaDaAgenda = {
  id: string;
  contrato: string;
  numero: number | null;
  paciente: string;
  tipo: 'periodica' | 'extra';
  dataPrevista: string;
  /** HH:MM (null nas visitas marcadas antes da hora existir). */
  hora: string | null;
  situacao: SituacaoDaVisita;
  feitaEm: string | null;
  canceladaEm: string | null;
  rascunho: boolean;
  /** Quem visita disse no app que estava no paciente (migração 20270329120000). */
  confirmadaEm: string | null;
  /** Visita de emergência, criada no app por quem visitou. */
  emergencia: boolean;
  visitanteId: string | null;
  visitante: string;
  funcao: string;
  feitaPor: string;
  frequenciaDias: number | null;
  modo: ModoDaVisita;
  /** A regra do paciente em palavras. */
  regraTexto: string;
  ultima: string | null;
  orientacoes: number;
  orientacoesAbertas: number;
  podeAgendar: boolean;
  podeVer: boolean;
};

/** Próximas datas da série, ainda não agendadas (para o calendário). */
export type VisitaPrevista = { contrato: string; paciente: string; data: string; hora: string | null; visitanteId: string | null; visitante: string; funcao: string; modo: ModoDaVisita; regra: string };

export type Agenda = {
  hoje: string;
  todas: boolean;
  visitas: VisitaDaAgenda[];
  previstas: VisitaPrevista[];
  semFrequencia: { contrato: string; numero: number | null; paciente: string; podeMudar: boolean }[];
  visitantes: PessoaQueVisita[];
  pacientes: { contrato: string; paciente: string; numero: number | null; podeMudar: boolean; regra: string | null }[];
};

export async function agendaDeVisitas(org: string, de: string, ate: string): Promise<Agenda> {
  const o = (await chamar<Record<string, unknown>>('clinica_agenda_visitas', { p_org: org, p_de: de, p_ate: ate })) ?? {};
  const lista = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  return {
    hoje: txt(o.hoje),
    todas: o.todas === true,
    visitas: lista(o.visitas).map((x) => ({
      id: txt(x.id),
      contrato: txt(x.contrato),
      numero: num(x.numero),
      paciente: txt(x.paciente),
      tipo: x.tipo === 'extra' ? 'extra' : 'periodica',
      dataPrevista: txt(x.data_prevista),
      hora: txt(x.hora) || null,
      situacao: (['agendada', 'feita', 'cancelada'].includes(txt(x.situacao)) ? txt(x.situacao) : 'agendada') as SituacaoDaVisita,
      feitaEm: txt(x.feita_em) || null,
      canceladaEm: txt(x.cancelada_em) || null,
      rascunho: x.rascunho === true,
      confirmadaEm: txt(x.confirmada_em) || null,
      emergencia: x.emergencia === true,
      visitanteId: txt(x.visitante_id) || null,
      visitante: txt(x.visitante),
      funcao: txt(x.funcao),
      feitaPor: txt(x.feita_por),
      frequenciaDias: num(x.frequencia_dias),
      modo: x.modo === 'datas_fixas' ? 'datas_fixas' : 'apos_visita',
      regraTexto: txt(x.regra),
      ultima: txt(x.ultima) || null,
      orientacoes: num(x.orientacoes) ?? 0,
      orientacoesAbertas: num(x.orientacoes_abertas) ?? 0,
      podeAgendar: x.pode_agendar === true,
      podeVer: x.pode_ver === true,
    })),
    previstas: lista(o.previstas).map((x) => ({
      contrato: txt(x.contrato),
      paciente: txt(x.paciente),
      data: txt(x.data),
      hora: txt(x.hora) || null,
      visitanteId: txt(x.visitante_id) || null,
      visitante: txt(x.visitante),
      funcao: txt(x.funcao),
      modo: x.modo === 'datas_fixas' ? 'datas_fixas' : 'apos_visita',
      regra: txt(x.regra),
    })),
    semFrequencia: lista(o.sem_frequencia).map((x) => ({ contrato: txt(x.contrato), numero: num(x.numero), paciente: txt(x.paciente), podeMudar: x.pode_mudar === true })),
    visitantes: lerPessoas(o.visitantes),
    pacientes: lista(o.pacientes).map((x) => ({ contrato: txt(x.contrato), paciente: txt(x.paciente), numero: num(x.numero), podeMudar: x.pode_mudar === true, regra: txt(x.regra) || null })),
  };
}

/** hora: HH:MM. */
/** `visitante` null: a visita é da equipe (migração 20270403120000). */
export async function agendarVisita(contrato: string, data: string, hora: string, visitante: string | null): Promise<void> {
  await chamar('clinica_agendar_visita', { p_contrato: contrato, p_data: data, p_hora: hora, p_visitante: visitante });
}

/** `visitante` null: fica como está (da equipe, ou com quem já começou). */
export async function reagendarVisita(visita: string, data: string, hora: string, visitante: string | null): Promise<void> {
  await chamar('clinica_reagendar_visita', { p_visita: visita, p_data: data, p_hora: hora, p_visitante: visitante });
}

export async function cancelarVisita(visita: string): Promise<void> {
  await chamar('clinica_cancelar_visita', { p_visita: visita });
}

// ---------------------------------------------------------------- uma visita

export type Resposta = { valor?: string | number; obs?: string; fotos?: string[] };
export type Orientacao = { id?: string; texto: string; prazo: string | null; feitaEm?: string | null; feitaPor?: string };
export type BlocoDoResumo = { secao: string; titulo: string; tom: 'ok' | 'atencao' | 'problema' | 'neutro'; valor: string | null; texto: string | null };

export type VisitaCompleta = {
  id: string;
  contrato: string;
  tipo: 'periodica' | 'extra';
  dataPrevista: string;
  hora: string | null;
  situacao: SituacaoDaVisita;
  paciente: string;
  visitante: string;
  funcao: string;
  feitaEm: string | null;
  feitaPor: string;
  itens: ItemDoRoteiro[];
  versaoDoRoteiro: number | null;
  respostas: Record<string, Resposta>;
  fotos: { caminho: string; legenda: string }[];
  observacoes: string;
  orientacoes: Orientacao[];
  resumo: { blocos: BlocoDoResumo[]; orientacoes: Orientacao[] } | null;
};

export async function lerVisita(visita: string): Promise<VisitaCompleta> {
  const o = (await chamar<Record<string, unknown>>('clinica_visita', { p_visita: visita })) ?? {};
  const rot = (o.roteiro ?? null) as Record<string, unknown> | null;
  const resumo = (o.resumo ?? null) as Record<string, unknown> | null;
  const lerOrientacoes = (v: unknown): Orientacao[] =>
    Array.isArray(v)
      ? v.map((x: Record<string, unknown>) => ({ id: txt(x.id) || undefined, texto: txt(x.texto), prazo: txt(x.prazo) || null, feitaEm: txt(x.feita_em) || null, feitaPor: txt(x.feita_por) }))
      : [];
  return {
    id: txt(o.id),
    contrato: txt(o.contrato),
    tipo: o.tipo === 'extra' ? 'extra' : 'periodica',
    dataPrevista: txt(o.data_prevista),
    hora: txt(o.hora) || null,
    situacao: (txt(o.situacao) || 'agendada') as SituacaoDaVisita,
    paciente: txt(o.paciente),
    visitante: txt(o.visitante),
    funcao: txt(o.funcao),
    feitaEm: txt(o.feita_em) || null,
    feitaPor: txt(o.feita_por),
    itens: lerItens(rot?.itens),
    versaoDoRoteiro: rot ? num(rot.versao) : null,
    respostas: (o.respostas && typeof o.respostas === 'object' ? o.respostas : {}) as Record<string, Resposta>,
    fotos: Array.isArray(o.fotos) ? o.fotos.map((f: Record<string, unknown>) => ({ caminho: txt(f.caminho), legenda: txt(f.legenda) })) : [],
    observacoes: txt(o.observacoes),
    orientacoes: lerOrientacoes(o.orientacoes),
    resumo: resumo
      ? {
          blocos: Array.isArray(resumo.blocos)
            ? resumo.blocos.map((b: Record<string, unknown>) => ({
                secao: txt(b.secao),
                titulo: txt(b.titulo),
                tom: (['ok', 'atencao', 'problema'].includes(txt(b.tom)) ? txt(b.tom) : 'neutro') as BlocoDoResumo['tom'],
                valor: txt(b.valor) || null,
                texto: txt(b.texto) || null,
              }))
            : [],
          orientacoes: lerOrientacoes(resumo.orientacoes),
        }
      : null,
  };
}

/** Endereço temporário (1 hora) de uma foto da visita (só quem vê a visita consegue). */
export async function linkDaFotoDaVisita(caminho: string): Promise<string | null> {
  const { data } = await servidor().storage.from('visitas').createSignedUrl(caminho, 3600);
  return data?.signedUrl ?? null;
}

// ---------------------------------------------------------------- textos e datas

/** Como a resposta aparece no painel. */
export function respostaEmTexto(item: ItemDoRoteiro, r: Resposta | undefined): string {
  if (!r) return '—';
  if (item.tipo === 'foto') return r.fotos?.length ? `${r.fotos.length} foto${r.fotos.length > 1 ? 's' : ''}` : '—';
  const v = r.valor;
  if (v === undefined || v === null || v === '') return '—';
  if (item.tipo === 'status') return v === 'ok' ? 'OK' : v === 'atencao' ? 'Atenção' : v === 'problema' ? 'Problema' : String(v);
  if (item.tipo === 'simnao') return v === 'sim' ? 'Sim' : v === 'nao' ? 'Não' : String(v);
  if (item.tipo === 'nota') return `${v} de 5`;
  if (item.tipo === 'numero') return `${v}${item.unidade ? ` ${item.unidade}` : ''}`;
  return String(v);
}

export function nomeDaFrequencia(dias: number | null): string {
  if (!dias) return 'Sem frequência';
  if (dias === 7) return 'Semanal';
  if (dias === 14) return 'Quinzenal';
  if (dias === 30) return 'Mensal';
  return `A cada ${dias} dias`;
}

/** AAAA-MM-DD ↔ DD/MM/AAAA. */
export const dataBr = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
export const ddmm = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
export function isoDeDataBr(br: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}

/** Confere e arruma uma hora digitada: "9", "930", "9:30", "09h30" → "09:30"; inválida → null. */
export function horaValida(texto: string): string | null {
  const limpo = texto.trim().toLowerCase().replace('h', ':');
  let m = /^(\d{1,2})(?::(\d{2}))?$/.exec(limpo);
  if (!m && /^\d{3,4}$/.test(limpo)) m = /^(\d{1,2})(\d{2})$/.exec(limpo);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Data e hora para mostrar: "05/01/2027 às 09:30" (sem hora: só a data). */
export const dataEHora = (iso: string | null | undefined, hora: string | null | undefined) => (hora ? `${dataBr(iso)} às ${hora}` : dataBr(iso));

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Dias entre duas datas AAAA-MM-DD (b - a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);
}

/** Sábado da semana de uma data (a semana vai de domingo a sábado). */
export function sabadoDaSemana(iso: string): string {
  return somarDias(iso, 6 - new Date(`${iso}T12:00:00Z`).getUTCDay());
}

/** Hora no fuso de Brasília (HH:MM) de um instante. */
export function horaEmBrasilia(instante: string): string {
  return new Date(new Date(instante).getTime() - 3 * 3_600_000).toISOString().slice(11, 16);
}

/** Data no fuso de Brasília (AAAA-MM-DD) de um instante. */
export function diaEmBrasilia(instante: string): string {
  return new Date(new Date(instante).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}
