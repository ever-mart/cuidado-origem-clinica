/**
 * contratos.ts — menu Contratos (migração 20270127120000_clinicas_menu_contratos.sql
 * do Cuidado em Dia). Só o administrativo vê e cria contratos (o banco confere).
 *
 * - paginaDeContratos: os vigentes (ou só os encerrados), de 10 em 10, em ordem
 *   do nome do paciente (migração 20270321120000), com número, paciente,
 *   responsável (o familiar responsável), telefone do responsável e situação.
 * - verContrato: um contrato com as pessoas dele (a família do paciente e os
 *   convites em aberto). Quem é convidado pela página do paciente aparece aqui.
 * - criarContrato / adicionarFamiliar: pela função "contas", que cria as
 *   contas dos familiares novos com a senha inicial. A senha vai só para a
 *   função: não volta na resposta e não fica guardada no painel.
 *
 * Telefone: só aparece o de quem já aceitou ser o familiar responsável ou o de
 * quem teve a conta criada pela clínica.
 */
import { lerEndereco } from '@/regras/cadastros/pessoas';
import { chamar } from '@/servidor/cliente';
import { chamarContas, comEmailDoConvite, lerEnvioDoConvite, type EnvioDoConvite } from '@/servidor/contas';
import { TOM_DO_ESTADO, type EstadoDoContrato, type Gestao, type SituacaoDoFamiliar } from '@/servidor/pacientes';
import { POR_PAGINA, type PedidoDePagina } from '@/servidor/paginas';
import type { Tom } from '@/tema/tokens';
import type { Endereco, Telefone } from '@/regras/campos/mascaras';

export type Responsavel = { nome: string; situacao: SituacaoDoFamiliar; telefone: Telefone | null; expiraEm: string | null };

export type ContratoNaLista = {
  contrato: string;
  numero: number;
  estado: EstadoDoContrato;
  motivoFim: 'cancelado' | 'recusado' | 'rescisao' | null;
  gestao: Gestao;
  criadoEm: string;
  inicioEm: string | null;
  encerraEm: string | null;
  fimEm: string | null;
  avisoPrevioDias: number;
  /** null no pedido ao titular (o painel só vê o primeiro nome com asteriscos). */
  nome: string | null;
  nomeMascarado: string | null;
  /** null no pedido ao titular: quem aprova é o titular, no app. */
  responsavel: Responsavel | null;
};

export type PessoaDoContrato = {
  /** 'familia': já faz parte da família no app; 'convite': convite em aberto (ou vencido). */
  tipo: 'familia' | 'convite';
  chave: string;
  nome: string;
  papel: string;
  titular: boolean;
  indicado: boolean;
  situacao: SituacaoDoFamiliar;
  expiraEm: string | null;
  temConta: boolean;
  telefone: Telefone | null;
};

export type ContratoDetalhado = ContratoNaLista & {
  pessoa: string | null;
  nascimento: string | null;
  pessoas: PessoaDoContrato[];
};

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const txtOuNulo = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
const objeto = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const objetos = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

function telefoneDe(v: unknown): Telefone | null {
  const t = objeto(v);
  if (!t || typeof t.numero !== 'string' || !t.numero) return null;
  return { ddi: txt(t.ddi) || '55', numero: t.numero, whatsapp: t.whatsapp === true };
}

function responsavelDe(v: unknown): Responsavel | null {
  const r = objeto(v);
  if (!r) return null;
  return {
    nome: txt(r.nome) || '—',
    situacao: (txt(r.situacao) || 'aguardando') as SituacaoDoFamiliar,
    telefone: telefoneDe(r.telefone),
    expiraEm: txtOuNulo(r.expira_em),
  };
}

function contratoDe(o: Record<string, unknown>): ContratoNaLista {
  return {
    contrato: txt(o.contrato),
    numero: Number(o.numero) || 0,
    estado: (txt(o.estado) || 'aguardando_familiar') as EstadoDoContrato,
    motivoFim: (txtOuNulo(o.motivo_fim) as ContratoNaLista['motivoFim']) ?? null,
    gestao: o.gestao === 'familia' ? 'familia' : 'clinica',
    criadoEm: txt(o.criado_em),
    inicioEm: txtOuNulo(o.inicio_em),
    encerraEm: txtOuNulo(o.encerra_em),
    fimEm: txtOuNulo(o.fim_em),
    avisoPrevioDias: Number(o.aviso_previo_dias) || 30,
    nome: txtOuNulo(o.nome),
    nomeMascarado: txtOuNulo(o.nome_mascarado),
    responsavel: responsavelDe(o.responsavel),
  };
}

/** "Nº 0007": o número do contrato com quatro dígitos. */
export const numeroDoContrato = (n: number | null | undefined) => (n ? `Nº ${String(n).padStart(4, '0')}` : 'Nº —');

/** Nome do paciente, ou o primeiro nome com asteriscos no pedido ao titular. */
export const pacienteDoContrato = (c: ContratoNaLista) => c.nome ?? c.nomeMascarado ?? '—';

/** Situação do contrato em palavras (o pedido recusado e a rescisão têm nome próprio). */
export function situacaoDoContrato(c: ContratoNaLista): string {
  if (c.estado === 'encerrado') {
    if (c.motivoFim === 'recusado') return 'Recusado pelo titular';
    if (c.motivoFim === 'cancelado') return 'Cancelado';
    return 'Encerrado';
  }
  return {
    aguardando_titular: 'Aguardando o titular',
    aguardando_familiar: 'Aguardando o familiar',
    ativo: 'Ativo',
    em_aviso: 'Em aviso prévio',
  }[c.estado];
}

/** Cor da etiqueta da situação (o pedido recusado em vermelho). */
export const tomDoContrato = (c: ContratoNaLista): Tom => (c.estado === 'encerrado' && c.motivoFim === 'recusado' ? 'perigo' : TOM_DO_ESTADO[c.estado]);

export type FiltroDeContratos = 'vigentes' | 'encerrados';

export type PaginaDeContratos = {
  contratos: ContratoNaLista[];
  /** Quantos há com a letra e a busca, em todas as páginas. */
  total: number;
  /** A página que veio (se a pedida não existe mais, o banco manda a última). */
  pagina: number;
  /** Quantos há ao todo nos vigentes (ou nos encerrados), sem letra nem busca. */
  totalDoFiltro: number;
  /** Quantos pacientes começam com cada letra. */
  letras: Record<string, number>;
};

export async function paginaDeContratos(clinica: string, pedido: PedidoDePagina<FiltroDeContratos>): Promise<PaginaDeContratos> {
  const o = await chamar<Record<string, unknown>>('clinica_contratos_pagina', {
    p_org: clinica,
    p_encerrados: pedido.filtro === 'encerrados',
    p_letra: pedido.letra,
    p_busca: pedido.busca,
    p_contratos: pedido.contratos,
    p_pagina: pedido.pagina,
    p_limite: POR_PAGINA,
  });
  return {
    contratos: objetos(o.contratos).map(contratoDe),
    total: Number(o.total) || 0,
    pagina: Number(o.pagina) || 1,
    totalDoFiltro: Number(o.total_do_filtro) || 0,
    letras: (o.letras ?? {}) as Record<string, number>,
  };
}

export async function verContrato(contrato: string): Promise<ContratoDetalhado> {
  const o = await chamar<Record<string, unknown>>('clinica_contrato', { p_contrato: contrato });
  return {
    ...contratoDe(o),
    pessoa: txtOuNulo(o.pessoa),
    nascimento: txtOuNulo(o.nascimento),
    pessoas: objetos(o.pessoas).map((p) => ({
      tipo: p.tipo === 'familia' ? 'familia' : 'convite',
      chave: txt(p.usuario) || txt(p.convite),
      nome: txt(p.nome) || '(sem nome)',
      papel: txt(p.papel),
      titular: p.titular === true,
      indicado: p.indicado === true,
      situacao: (txt(p.situacao) || 'aguardando') as SituacaoDoFamiliar,
      expiraEm: txtOuNulo(p.expira_em),
      temConta: p.tipo === 'familia' || p.tem_conta === true,
      telefone: telefoneDe(p.telefone),
    })),
  };
}

// ------------------------------------------------ criar o contrato e adicionar familiares

export type EnderecoDoFamiliar = { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };

/**
 * Um familiar como vai para a função "contas". Quem já tem conta vai só com o
 * CPF (entra com a senha dele); quem não tem vai com os dados e a senha inicial.
 */
export type FamiliarParaEnviar =
  | { cpf: string }
  | { cpf: string; nome: string; email: string; telefone: Telefone; endereco: EnderecoDoFamiliar; senha: string };

export type ContaDoFamiliarNoContrato = 'criada' | 'existente';

export type ContratoCriado = {
  tipo: 'novo' | 'pedido';
  contrato: string;
  numero: number | null;
  /** Para o familiar responsável e cada um dos outros, na ordem enviada. */
  contas: ContaDoFamiliarNoContrato[];
  /** O e-mail do convite de cada um, na mesma ordem. */
  emails: EnvioDoConvite[];
};

export async function criarContrato(dados: {
  clinica: string;
  cpf: string;
  nome: string;
  nascimento: string;
  avisoDias: number;
  gestao: Gestao;
  /** null no pedido ao titular (pessoa que já usa o app). */
  indicado: FamiliarParaEnviar | null;
  outros: FamiliarParaEnviar[];
}): Promise<ContratoCriado> {
  const r = await chamarContas({
    acao: 'criar_contrato_clinica',
    clinica: dados.clinica,
    cpf: dados.cpf,
    nome: dados.nome,
    nascimento: dados.nascimento,
    aviso: dados.avisoDias,
    gestao: dados.gestao,
    familiar: dados.indicado,
    familiares: dados.outros,
    ...comEmailDoConvite(),
  });
  const o = objeto(r.resultado) ?? {};
  const contas = Array.isArray(r.contas) ? (r.contas as unknown[]).map((v): ContaDoFamiliarNoContrato => (v === 'criada' ? 'criada' : 'existente')) : [];
  const recebidos: unknown[] = Array.isArray(r.emails) ? r.emails : [];
  const emails = contas.map((_, i) => lerEnvioDoConvite(recebidos[i]));
  return { tipo: o.resultado === 'pedido' ? 'pedido' : 'novo', contrato: txt(o.contrato), numero: Number(o.numero) || null, contas, emails };
}

/** Mais um familiar num contrato em andamento (página do contrato ou do paciente). */
export async function adicionarFamiliar(contrato: string, familiar: FamiliarParaEnviar): Promise<{ conta: ContaDoFamiliarNoContrato; email: EnvioDoConvite }> {
  const r = await chamarContas({ acao: 'adicionar_familiar_clinica', contrato, ...familiar, ...comEmailDoConvite() });
  return { conta: r.conta === 'criada' ? 'criada' : 'existente', email: lerEnvioDoConvite(r.email) };
}

// ------------------------------------------------ editar uma pessoa do contrato (migração 20270224120000)

/**
 * O que a clínica pode mudar (quem decide é o banco). O limite é o aceite:
 *  - tudo: conta criada pela clínica, de quem ainda não aceitou o convite;
 *  - aceito: a pessoa já aceitou; agora só ela muda, no app;
 *  - nada: a conta é da própria pessoa;
 *  - sem_conta: convite de quem ainda não tem conta.
 */
export type FichaDaPessoa =
  | { nivel: 'aceito' | 'nada' | 'sem_conta' }
  | { nivel: 'tudo'; nome: string; email: string; cpf: string | null; telefone: Telefone | null; endereco: Endereco | null };

const alvoDe = (p: PessoaDoContrato) => (p.tipo === 'familia' ? { usuario: p.chave, convite: null } : { usuario: null, convite: p.chave });

export async function verPessoaDoContrato(contrato: string, pessoa: PessoaDoContrato): Promise<FichaDaPessoa> {
  const alvo = alvoDe(pessoa);
  const o = await chamar<Record<string, unknown>>('clinica_ver_pessoa_do_contrato', { p_contrato: contrato, p_usuario: alvo.usuario, p_convite: alvo.convite });
  if (o.nivel !== 'tudo') return { nivel: o.nivel === 'sem_conta' || o.nivel === 'aceito' ? o.nivel : 'nada' };
  return {
    nivel: 'tudo',
    nome: txt(o.nome),
    email: txt(o.email),
    cpf: txtOuNulo(o.cpf),
    telefone: telefoneDe(o.telefone),
    endereco: lerEndereco(o.endereco),
  };
}

/**
 * Salva os dados. Com `senha`, cria uma nova senha inicial e devolve o CPF (o
 * usuário do login), para entregar os dados de acesso.
 */
export async function salvarPessoaDoContrato(
  contrato: string,
  pessoa: PessoaDoContrato,
  dados: { nome: string; email: string; telefone: Telefone; endereco: Endereco; senha: string | null }
): Promise<{ cpf: string | null }> {
  const r = await chamarContas({ acao: 'mudar_pessoa_contrato_clinica', contrato, ...alvoDe(pessoa), ...dados });
  return { cpf: txtOuNulo(r.cpf) };
}
