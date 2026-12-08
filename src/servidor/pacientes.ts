/**
 * pacientes.ts — pacientes da clínica e contratos (migrações
 * 20261226120000_clinicas_pacientes_e_contratos.sql e 20261228120000_ajustes_painel_e_contas.sql
 * do Cuidado em Dia). A lista traz também os pedidos que o titular recusou (90 dias).
 * Ver: técnico e administrativo. Família e ações: só o administrativo (o banco confere).
 */
import { chamar } from '@/servidor/cliente';
import type { Tom } from '@/tema/tokens';

export type EstadoDoContrato = 'aguardando_titular' | 'aguardando_familiar' | 'ativo' | 'em_aviso' | 'encerrado';
export type SituacaoDoFamiliar = 'aguardando' | 'aceito' | 'recusado' | 'vencido' | 'cancelado';

export type Paciente = {
  contrato: string;
  estado: EstadoDoContrato;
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
    estado: (txt(o.estado) || 'aguardando_familiar') as EstadoDoContrato,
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
  };
}

export async function listarPacientes(org: string): Promise<Paciente[]> {
  return objetos(await chamar('clinica_pacientes', { p_org: org })).map(pacienteDe);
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

export async function reenviarConviteDoFamiliar(contrato: string): Promise<void> {
  await chamar('clinica_reenviar_convite_familiar', { p_contrato: contrato });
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

/** O convite não foi aceito: pedido recusado pelo titular, ou familiar indicado que recusou / deixou vencer. */
export const conviteNaoAceito = (p: Paciente) =>
  pedidoRecusado(p) || (p.estado === 'aguardando_familiar' && !!p.familiar && ['recusado', 'vencido', 'cancelado'].includes(p.familiar.situacao));

/** Etiqueta da situação do contrato. */
export function rotuloDoEstado(p: Paciente): string {
  return pedidoRecusado(p) ? 'Recusado pelo titular' : NOMES_ESTADO[p.estado];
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
