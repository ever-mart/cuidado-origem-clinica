/**
 * pacientes.ts — pacientes da clínica e contratos (migrações
 * 20261226120000_clinicas_pacientes_e_contratos.sql e 20261228120000_ajustes_painel_e_contas.sql
 * do Cuidado em Dia). A lista traz também os pedidos que o titular recusou (90 dias).
 * Ver: técnico e administrativo. Família e ações: só o administrativo (o banco confere).
 * Tipo do contrato (migração 20270109120000): quem faz a gestão dos cuidados.
 */
import { chamar } from '@/servidor/cliente';
import { POR_PAGINA, type PedidoDePagina } from '@/servidor/paginas';
import type { Tom } from '@/tema/tokens';

export type EstadoDoContrato = 'aguardando_titular' | 'aguardando_familiar' | 'ativo' | 'em_aviso' | 'encerrado';
export type SituacaoDoFamiliar = 'aguardando' | 'aceito' | 'recusado' | 'vencido' | 'cancelado';

/**
 * Quem faz a gestão dos cuidados (migração 20270109120000):
 *  - 'clinica': a clínica faz a gestão; a família só acompanha;
 *  - 'familia': a família continua fazendo a gestão; a clínica cuida dos
 *    cuidadores e dos atendimentos de especialistas (o profissional entra como
 *    Cuidador e ajusta só os turnos).
 */
export type Gestao = 'clinica' | 'familia';
export const NOMES_GESTAO: Record<Gestao, string> = {
  clinica: 'Gestão pela clínica',
  familia: 'Gestão pela família',
};
export const DESCRICAO_GESTAO: Record<Gestao, string> = {
  clinica: 'A clínica faz a gestão dos cuidados (plano, turnos e equipe). A família acompanha tudo pelo app.',
  familia:
    'A família continua fazendo a gestão dos cuidados. A clínica cuida dos cuidadores e dos atendimentos de especialistas (fisioterapia, fonoaudiologia, enfermagem etc.) e ajusta os turnos.',
};

export type Paciente = {
  contrato: string;
  /** Número do contrato na clínica (migração 20270127120000); null num banco sem ela. */
  numero: number | null;
  estado: EstadoDoContrato;
  /** Banco sem a migração 20270109120000: sempre 'clinica'. */
  gestao: Gestao;
  avisoPrevioDias: number;
  criadoEm: string;
  inicioEm: string | null;
  encerraEm: string | null;
  /** 'recusado': pedido ao titular que ele recusou; 'cancelado': a clínica cancelou antes de começar. */
  motivoFim: 'cancelado' | 'recusado' | 'rescisao' | null;
  fimEm: string | null;
  /** Pedido a quem já usa o app: só o primeiro nome com asteriscos ("Maria ****"). */
  nomeMascarado: string | null;
  /** null enquanto é um pedido a quem já usa o app (o painel não vê nada da pessoa). */
  pessoa: string | null;
  nome: string | null;
  rotulo: string | null;
  nascimento: string | null;
  familiar: { nome: string; situacao: SituacaoDoFamiliar; expiraEm: string | null } | null;
  /** Etapa 5: a pessoa logada é da equipe deste paciente pela clínica. */
  minhaEquipe: boolean;
  /** Etapa 5: a pessoa logada vê os registros (técnico ou da equipe; o administrativo não). */
  vejoRegistros: boolean;
  /** Etapa 5: o papel da pessoa logada na equipe do paciente ('responsavel' = profissional). */
  meuPapel: 'responsavel' | 'cuidador' | null;
  /** Etapa 6: o andamento da rescisão (null = nunca pedida). */
  rescisao: Rescisao | null;
};

export type CaminhoDaFamilia = 'plano_proprio' | 'gratuito' | 'nova_clinica';
export const NOMES_CAMINHO: Record<CaminhoDaFamilia, string> = {
  plano_proprio: 'Plano próprio (30 dias de cortesia, se não tiver assinatura)',
  gratuito: 'Gratuito',
  nova_clinica: 'Outra clínica (a nova clínica envia o pedido de contrato)',
};
export type Rescisao = {
  pedidoEm: string;
  lado: 'clinica' | 'familia';
  por: string | null;
  motivo: string | null;
  observacao: string | null;
  caminho: CaminhoDaFamilia | null;
  confirmadoEm: string | null;
  confirmadoPor: string | null;
  familiares: number;
  lembrete7Em: string | null;
  lembrete1Em: string | null;
  podeDesistir: boolean;
};

export type MembroDaFamilia = { usuarioId: string; nome: string; papel: string; indicado: boolean };
export type ConviteDaFamilia = { id: string; rotulo: string; papel: string; expiraEm: string; indicado: boolean };
export type PacienteDetalhado = Paciente & { familia: MembroDaFamilia[] | null; convites: ConviteDaFamilia[] };

export const NOMES_ESTADO: Record<EstadoDoContrato, string> = {
  aguardando_titular: 'Aguardando o titular',
  aguardando_familiar: 'Aguardando o familiar',
  ativo: 'Ativo',
  em_aviso: 'Em aviso prévio',
  encerrado: 'Encerrado',
};

export const TOM_DO_ESTADO: Record<EstadoDoContrato, Tom> = {
  aguardando_titular: 'info',
  aguardando_familiar: 'info',
  ativo: 'sucesso',
  em_aviso: 'atencao',
  encerrado: 'neutra',
};

export const NOMES_SITUACAO_FAMILIAR: Record<SituacaoDoFamiliar, string> = {
  aguardando: 'Convite enviado',
  aceito: 'Aceitou',
  recusado: 'Recusou o convite',
  vencido: 'Convite vencido',
  cancelado: 'Convite cancelado',
};

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const txtOuNulo = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
const objetos = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

function pacienteDe(o: Record<string, unknown>): Paciente {
  const f = o.familiar && typeof o.familiar === 'object' ? (o.familiar as Record<string, unknown>) : null;
  return {
    contrato: txt(o.contrato),
    numero: Number.isInteger(o.numero) ? (o.numero as number) : null,
    estado: (txt(o.estado) || 'aguardando_familiar') as EstadoDoContrato,
    gestao: o.gestao === 'familia' ? 'familia' : 'clinica',
    avisoPrevioDias: Number(o.aviso_previo_dias) || 30,
    criadoEm: txt(o.criado_em),
    inicioEm: txtOuNulo(o.inicio_em),
    encerraEm: txtOuNulo(o.encerra_em),
    motivoFim: (txtOuNulo(o.motivo_fim) as Paciente['motivoFim']) ?? null,
    fimEm: txtOuNulo(o.fim_em),
    nomeMascarado: txtOuNulo(o.nome_mascarado),
    pessoa: txtOuNulo(o.pessoa),
    nome: txtOuNulo(o.nome),
    rotulo: txtOuNulo(o.rotulo),
    nascimento: txtOuNulo(o.nascimento),
    minhaEquipe: o.minha_equipe === true,
    vejoRegistros: o.vejo_registros === true,
    meuPapel: o.meu_papel === 'responsavel' || o.meu_papel === 'cuidador' ? o.meu_papel : null,
    familiar: f ? { nome: txt(f.nome) || '—', situacao: (txt(f.situacao) || 'aguardando') as SituacaoDoFamiliar, expiraEm: txtOuNulo(f.expira_em) } : null,
    rescisao: rescisaoDe(o.rescisao),
  };
}

function rescisaoDe(v: unknown): Rescisao | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const caminho = txt(r.caminho);
  return {
    pedidoEm: txt(r.pedido_em),
    lado: r.lado === 'familia' ? 'familia' : 'clinica',
    por: txtOuNulo(r.por),
    motivo: txtOuNulo(r.motivo),
    observacao: txtOuNulo(r.observacao),
    caminho: caminho === 'plano_proprio' || caminho === 'gratuito' || caminho === 'nova_clinica' ? caminho : null,
    confirmadoEm: txtOuNulo(r.confirmado_em),
    confirmadoPor: txtOuNulo(r.confirmado_por),
    familiares: Number(r.familiares) || 0,
    lembrete7Em: txtOuNulo(r.lembrete_7_em),
    lembrete1Em: txtOuNulo(r.lembrete_1_em),
    podeDesistir: r.pode_desistir === true,
  };
}

/** Contrato que terminou pela rescisão (a clínica lê só o período dele). */
export const encerradoPorRescisao = (p: Paciente) => p.estado === 'encerrado' && p.motivoFim === 'rescisao';

/** Etapa 6: o administrativo pede a rescisão; devolve quando o contrato termina. */
export async function pedirRescisao(contrato: string, motivo: string, observacao: string): Promise<string> {
  return String(await chamar('pedir_rescisao', { p_contrato: contrato, p_motivo: motivo, p_observacao: observacao || null }));
}

/** Só quem pediu desiste, enquanto o aviso prévio corre. */
export async function desistirRescisao(contrato: string): Promise<void> {
  await chamar('desistir_rescisao', { p_contrato: contrato });
}

export async function listarPacientes(org: string): Promise<Paciente[]> {
  return objetos(await chamar('clinica_pacientes', { p_org: org })).map(pacienteDe);
}

export type FiltroDePacientes = 'todos' | 'ativos' | 'aguardando' | 'nao_aceitos' | 'aviso' | 'encerrados';

export type PaginaDePacientes = {
  pacientes: Paciente[];
  /** Quantos há no filtro completo (situação, letra e busca), em todas as páginas. */
  total: number;
  /** A página que veio (se a pedida não existe mais, o banco manda a última). */
  pagina: number;
  contagem: Record<FiltroDePacientes, number>;
  /** Quantos começam com cada letra, na situação escolhida. */
  letras: Record<string, number>;
};

/**
 * Uma página da lista, em ordem alfabética (migração 20270321120000): o banco
 * filtra, conta e manda só os 10 da página. `contratos`: os achados pelo CPF.
 */
export async function paginaDePacientes(org: string, pedido: PedidoDePagina<FiltroDePacientes>): Promise<PaginaDePacientes> {
  const o = await chamar<Record<string, unknown>>('clinica_pacientes_pagina', {
    p_org: org,
    p_filtro: pedido.filtro,
    p_letra: pedido.letra,
    p_busca: pedido.busca,
    p_contratos: pedido.contratos,
    p_pagina: pedido.pagina,
    p_limite: POR_PAGINA,
  });
  const n = (o.contagem ?? {}) as Record<string, unknown>;
  const conta = (f: FiltroDePacientes) => Number(n[f]) || 0;
  return {
    pacientes: objetos(o.pacientes).map(pacienteDe),
    total: Number(o.total) || 0,
    pagina: Number(o.pagina) || 1,
    contagem: { todos: conta('todos'), ativos: conta('ativos'), aguardando: conta('aguardando'), nao_aceitos: conta('nao_aceitos'), aviso: conta('aviso'), encerrados: conta('encerrados') },
    letras: (o.letras ?? {}) as Record<string, number>,
  };
}

/**
 * Contratos com cuidador na equipe e nenhum turno ativo: o cuidador não consegue
 * abrir o plantão nem registrar (migração 20270302120000 do Cuidado em Dia).
 * Banco sem a migração: lista vazia (o aviso só não aparece).
 */
export async function contratosSemTurno(org: string): Promise<string[]> {
  try {
    const r = await chamar<unknown>('clinica_pacientes_sem_turno', { p_org: org });
    return Array.isArray(r) ? r.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function verPaciente(contrato: string): Promise<PacienteDetalhado> {
  const o = await chamar<Record<string, unknown>>('clinica_paciente', { p_contrato: contrato });
  return {
    ...pacienteDe(o),
    familia: Array.isArray(o.familia)
      ? objetos(o.familia).map((m) => ({ usuarioId: txt(m.usuario_id), nome: txt(m.nome) || '(sem nome)', papel: txt(m.papel), indicado: m.indicado === true }))
      : null,
    convites: objetos(o.convites).map((c) => ({ id: txt(c.id), rotulo: txt(c.rotulo), papel: txt(c.papel), expiraEm: txt(c.expira_em), indicado: c.indicado === true })),
  };
}

/** Convite em aberto da família, aberto pelo administrativo (migração 20270122120000). */
export type ConviteDaFamiliaAberto = {
  id: string;
  rotulo: string;
  indicado: boolean;
  criadoEm: string;
  expiraEm: string;
  /** Só dígitos. null: convite feito antes de o painel guardar o CPF (é preciso digitar de novo). */
  cpf: string | null;
  nome: string | null;
};

export async function verConviteDoFamiliar(convite: string): Promise<ConviteDaFamiliaAberto> {
  const o = await chamar<Record<string, unknown>>('clinica_ver_convite_familiar', { p_convite: convite });
  return {
    id: txt(o.id),
    rotulo: txt(o.rotulo),
    indicado: o.indicado === true,
    criadoEm: txt(o.criado_em),
    expiraEm: txt(o.expira_em),
    cpf: txtOuNulo(o.cpf),
    nome: txtOuNulo(o.nome),
  };
}

export async function reenviarConviteDoFamiliar(contrato: string): Promise<void> {
  await chamar('clinica_reenviar_convite_familiar', { p_contrato: contrato });
}

/** O administrativo escolhe quem faz a gestão, antes de o contrato começar. */
export async function definirGestao(contrato: string, gestao: Gestao): Promise<void> {
  await chamar('clinica_definir_gestao', { p_contrato: contrato, p_gestao: gestao });
}

export async function cancelarContrato(contrato: string): Promise<void> {
  await chamar('clinica_cancelar_contrato', { p_contrato: contrato });
}

/** Nome para mostrar: o nome, ou (pedido ao titular) o primeiro nome com asteriscos e o rótulo do CPF. */
export function nomeDoPaciente(p: Paciente): string {
  if (p.nome) return p.nome;
  if (p.nomeMascarado && p.rotulo) return `${p.nomeMascarado} · ${p.rotulo}`;
  return p.nomeMascarado ?? p.rotulo ?? 'Pessoa que já usa o app';
}

/** O pedido ao titular foi recusado (o contrato nem começou). */
export const pedidoRecusado = (p: Paciente) => p.estado === 'encerrado' && p.motivoFim === 'recusado';

/** Etiqueta da situação do contrato. */
export function rotuloDoEstado(p: Paciente): string {
  return pedidoRecusado(p) ? 'Recusado pelo titular' : encerradoPorRescisao(p) ? 'Contrato encerrado' : NOMES_ESTADO[p.estado];
}
export function tomDoEstado(p: Paciente): Tom {
  return pedidoRecusado(p) ? 'perigo' : TOM_DO_ESTADO[p.estado];
}

/** "84 anos" a partir de dd/mm/aaaa. */
export function idade(nascimento: string | null): string | null {
  const m = nascimento?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const hoje = new Date();
  let anos = hoje.getFullYear() - Number(m[3]);
  if (hoje.getMonth() + 1 < Number(m[2]) || (hoje.getMonth() + 1 === Number(m[2]) && hoje.getDate() < Number(m[1]))) anos--;
  return anos >= 0 && anos < 130 ? `${anos} anos` : null;
}
