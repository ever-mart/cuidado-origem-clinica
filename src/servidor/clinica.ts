/**
 * clinica.ts — o que o painel lê e grava no banco do Cuidado em Dia
 * (migração 20261222120000_clinicas_e_contratos.sql). Toda permissão é
 * conferida no banco; o painel só esconde o que a pessoa não pode usar.
 */
import * as Crypto from 'expo-crypto';

import { lerEndereco, lerTelefone } from '@/regras/cadastros/pessoas';
import type { Endereco, Telefone } from '@/regras/campos/mascaras';
import { chamar, mensagemDoErro, servidor } from '@/servidor/cliente';

export type Situacao = 'pendente' | 'em_analise' | 'ativa' | 'suspensa';
export type Cobranca = 'piloto' | 'em_dia' | 'atrasada' | 'somente_leitura';
export type TipoDocumento = 'alvara_sanitario' | 'registro_conselho_rt' | 'outro';

/** Uma clínica de que faço parte, com as minhas funções nela. */
export type MinhaClinica = {
  id: string;
  nome: string;
  situacao: Situacao;
  cobranca: Cobranca;
  tecnico: boolean;
  administrativo: boolean;
  profissional: boolean;
  cuidador: boolean;
};

export type Documento = {
  id: string;
  tipo: TipoDocumento;
  validoAte: string | null;
  enviadoEm: string;
  conferidoEm: string | null;
  recusadoMotivo: string | null;
};

/** Telefone, e-mail e endereço da clínica (aparecem nos Contatos do app da família). */
export type ContatoDaClinica = { telefone: Telefone | null; email: string | null; endereco: Endereco | null };

export type DadosDaClinica = ContatoDaClinica & {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  cnes: string | null;
  situacao: Situacao;
  cobranca: Cobranca;
  pilotoAte: string | null;
  pendencias: string[];
  pacientesAtivos: number;
  membros: number;
  documentos: Documento[];
};

export type Conselho = { sigla: string; uf: string; numero: string };

export type Membro = {
  usuarioId: string;
  nome: string;
  tecnico: boolean;
  administrativo: boolean;
  profissional: boolean;
  cuidador: boolean;
  vinculoTrabalho: 'clt' | 'pj' | null;
  conselho: Conselho | null;
  entrouEm: string;
  desligadoEm: string | null;
};

/** Convite enviado, em aberto. pacientes = para quantos pacientes o convite foi enviado (migração 20270126120000). */
export type ConviteDaClinica = {
  id: string;
  rotulo: string;
  funcoes: string[];
  vinculoTrabalho: string | null;
  criadoEm: string;
  expiraEm: string;
  pacientes: number;
};

/**
 * Cadastrado na equipe, ainda sem convite (migração 20270126120000): o convite
 * sai quando o responsável técnico põe a pessoa num paciente. contaDaClinica =
 * a conta foi criada pela clínica (nome completo); senão, nome mascarado.
 */
export type CadastroNaEquipe = {
  id: string;
  nome: string;
  funcoes: string[];
  vinculoTrabalho: string | null;
  conselho: Conselho | null;
  criadoEm: string;
  contaDaClinica: boolean;
};

/** Convite que recebi (para o meu CPF). */
export type MeuConvite = { id: string; clinica: string; funcoes: string[]; vinculoTrabalho: string | null; expiraEm: string };

export const NOMES_SITUACAO: Record<Situacao, string> = { pendente: 'Pendente', em_analise: 'Em análise', ativa: 'Ativa', suspensa: 'Suspensa' };

export const NOMES_DOCUMENTO: Record<TipoDocumento, string> = {
  alvara_sanitario: 'Alvará sanitário',
  registro_conselho_rt: 'Registro do responsável técnico no conselho',
  outro: 'Outro documento',
};

export const NOMES_PENDENCIA: Record<string, string> = {
  cnes: 'CNES (a Nexxiva cadastra)',
  tecnico: 'responsável técnico',
  administrativo: 'responsável administrativo',
  alvara_sanitario: 'alvará sanitário conferido pela Nexxiva',
  registro_conselho_rt: 'registro do técnico no conselho conferido pela Nexxiva',
};

export const NOMES_FUNCAO: Record<string, string> = {
  tecnico: 'Responsável técnico',
  administrativo: 'Responsável administrativo',
  profissional: 'Coordenador de Cuidados',
  cuidador: 'Cuidador',
};

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const txtOuNulo = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const objetos = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

function conselhoDe(v: unknown): Conselho | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return { sigla: txt(o.sigla), uf: txt(o.uf), numero: txt(o.numero) };
}

export async function minhasClinicas(): Promise<MinhaClinica[]> {
  return objetos(await chamar('minhas_clinicas')).map((o) => ({
    id: txt(o.id),
    nome: txt(o.nome),
    situacao: (txt(o.situacao) || 'pendente') as Situacao,
    cobranca: (txt(o.cobranca) || 'em_dia') as Cobranca,
    tecnico: o.tecnico === true,
    administrativo: o.administrativo === true,
    profissional: o.profissional === true,
    cuidador: o.cuidador === true,
  }));
}

export async function dadosDaClinica(org: string): Promise<DadosDaClinica> {
  const o = await chamar<Record<string, unknown>>('minha_clinica', { p_org: org });
  return {
    id: txt(o.id),
    cnpj: txt(o.cnpj),
    razaoSocial: txt(o.razao_social),
    nomeFantasia: txtOuNulo(o.nome_fantasia),
    cnes: txtOuNulo(o.cnes),
    telefone: lerTelefone(o.telefone),
    email: txtOuNulo(o.email),
    endereco: lerEndereco(o.endereco),
    situacao: (txt(o.situacao) || 'pendente') as Situacao,
    cobranca: (txt(o.cobranca) || 'em_dia') as Cobranca,
    pilotoAte: txtOuNulo(o.piloto_ate),
    pendencias: lista(o.pendencias),
    pacientesAtivos: Number(o.pacientes_ativos) || 0,
    membros: Number(o.membros) || 0,
    documentos: objetos(o.documentos).map((d) => ({
      id: txt(d.id),
      tipo: (txt(d.tipo) || 'outro') as TipoDocumento,
      validoAte: txtOuNulo(d.valido_ate),
      enviadoEm: txt(d.enviado_em),
      conferidoEm: txtOuNulo(d.conferido_em),
      recusadoMotivo: txtOuNulo(d.recusado_motivo),
    })),
  };
}

/** Grava o telefone, o e-mail e o endereço da clínica (técnico ou administrativo). Vazio apaga. */
export async function salvarContatoDaClinica(org: string, c: ContatoDaClinica): Promise<void> {
  await chamar('salvar_contato_clinica', { p_org: org, p_telefone: c.telefone, p_email: c.email ?? '', p_endereco: c.endereco });
}

const EXTENSOES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

/**
 * Envia um documento: o arquivo vai para o Storage (bucket privado "clinicas",
 * pasta = id da clínica) e o registro vai para a conferência da Nexxiva.
 * PDF, JPG ou PNG de até 10 MB (o bucket confere).
 */
export async function enviarDocumento(org: string, tipo: TipoDocumento, arquivo: Blob, validoAte: string | null): Promise<void> {
  const extensao = EXTENSOES[arquivo.type];
  if (!extensao) throw new Error('Envie um PDF, JPG ou PNG.');
  if (arquivo.size > 10 * 1024 * 1024) throw new Error('O arquivo passa de 10 MB.');
  const caminho = `${org}/${tipo}-${Crypto.randomUUID()}.${extensao}`;
  const { error } = await servidor().storage.from('clinicas').upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) throw new Error(mensagemDoErro(error));
  await chamar('registrar_documento_clinica', { p_org: org, p_tipo: tipo, p_arquivo: caminho, p_valido_ate: validoAte });
}

export async function equipeDaClinica(org: string): Promise<{ membros: Membro[]; convites: ConviteDaClinica[]; cadastros: CadastroNaEquipe[] }> {
  const o = await chamar<Record<string, unknown>>('membros_da_clinica', { p_org: org });
  return {
    membros: objetos(o.membros).map((m) => ({
      usuarioId: txt(m.usuario_id),
      nome: txt(m.nome) || '(sem nome)',
      tecnico: m.tecnico === true,
      administrativo: m.administrativo === true,
      profissional: m.profissional === true,
      cuidador: m.cuidador === true,
      vinculoTrabalho: m.vinculo_trabalho === 'clt' || m.vinculo_trabalho === 'pj' ? m.vinculo_trabalho : null,
      conselho: conselhoDe(m.conselho),
      entrouEm: txt(m.entrou_em),
      desligadoEm: txtOuNulo(m.desligado_em),
    })),
    convites: objetos(o.convites).map((c) => ({
      id: txt(c.id),
      rotulo: txt(c.rotulo),
      funcoes: lista(c.funcoes),
      vinculoTrabalho: txtOuNulo(c.vinculo_trabalho),
      criadoEm: txt(c.criado_em),
      expiraEm: txt(c.expira_em),
      pacientes: Number(c.pacientes) || 0,
    })),
    cadastros: objetos(o.cadastros).map((c) => ({
      id: txt(c.id),
      nome: txt(c.nome),
      funcoes: lista(c.funcoes),
      vinculoTrabalho: txtOuNulo(c.vinculo_trabalho),
      conselho: conselhoDe(c.conselho),
      criadoEm: txt(c.criado_em),
      contaDaClinica: c.conta_da_clinica === true,
    })),
  };
}

// ------------------------------------------------ acesso ao app (migração 20270209120000)

/**
 * A situação do acesso de um cuidador ou profissional:
 *  - pronto: já tem a senha dele (conta própria ou já fez o 1º acesso);
 *  - link_enviado / link_vencido / sem_link: conta criada pela clínica, ainda sem o 1º acesso.
 * temApp: já entrou no app em algum celular com os avisos ligados (recebe o aviso da escala).
 */
export type AcessoDaPessoa = {
  usuarioId: string;
  contaDaClinica: boolean;
  situacao: 'pronto' | 'link_enviado' | 'link_vencido' | 'sem_link';
  linkCriadoEm: string | null;
  linkExpiraEm: string | null;
  emailEnviadoEm: string | null;
  temApp: boolean;
};

const SITUACOES_DO_ACESSO: AcessoDaPessoa['situacao'][] = ['pronto', 'link_enviado', 'link_vencido', 'sem_link'];

/** Técnico e administrativo: o acesso de cada cuidador e profissional ativo, por conta. */
export async function acessosDaEquipe(org: string): Promise<Map<string, AcessoDaPessoa>> {
  const lidos = objetos(await chamar<unknown>('clinica_acessos_da_equipe', { p_org: org }));
  return new Map(
    lidos.map((a) => {
      const situacao = SITUACOES_DO_ACESSO.includes(a.situacao as AcessoDaPessoa['situacao']) ? (a.situacao as AcessoDaPessoa['situacao']) : 'pronto';
      const acesso: AcessoDaPessoa = {
        usuarioId: txt(a.usuario_id),
        contaDaClinica: a.conta_da_clinica === true,
        situacao,
        linkCriadoEm: txtOuNulo(a.link_criado_em),
        linkExpiraEm: txtOuNulo(a.link_expira_em),
        emailEnviadoEm: txtOuNulo(a.email_enviado_em),
        temApp: a.tem_app === true,
      };
      return [acesso.usuarioId, acesso] as const;
    })
  );
}

export async function cancelarConvite(convite: string): Promise<void> {
  await chamar('cancelar_convite_clinica', { p_convite: convite });
}

export async function desligarMembro(org: string, usuario: string): Promise<void> {
  await chamar('desligar_membro_clinica', { p_org: org, p_usuario: usuario });
}

export async function meusConvites(): Promise<MeuConvite[]> {
  return objetos(await chamar('meus_convites_clinica')).map((c) => ({
    id: txt(c.id),
    clinica: txt(c.clinica),
    funcoes: lista(c.funcoes),
    vinculoTrabalho: txtOuNulo(c.vinculo_trabalho),
    expiraEm: txt(c.expira_em),
  }));
}

export async function responderConvite(convite: string, aceito: boolean): Promise<void> {
  await chamar('responder_convite_clinica', { p_convite: convite, p_aceito: aceito });
}

/** Este login ainda vale? (o limite de aparelhos pode ter desconectado este navegador) */
/**
 * A conta logada pode usar o painel? (RT, administrativo ou profissional de
 * uma clínica, ou com convite aberto para uma dessas funções.) Cuidadores e
 * familiares não. Quem decide é o banco; enquanto o banco ainda não tiver a
 * função (migração 20270107120000), responde "sim" para não travar o painel.
 */
export async function possoUsarPainel(): Promise<boolean> {
  const { data, error } = await servidor().rpc('posso_usar_painel');
  if (error) {
    if (error.code === 'PGRST202' || /posso_usar_painel/.test(error.message)) return true;
    throw new Error(error.message);
  }
  return data !== false;
}

export async function sessaoAindaVale(codigoDoAparelho: string): Promise<boolean> {
  const r = await chamar<{ estado?: string }>('conferir_aparelho', { p_codigo: codigoDoAparelho });
  return r?.estado !== 'desconectado';
}

// ---------- formatos ----------

/** O CNPJ pode ter letras nas 12 primeiras posições (desde julho de 2026). */
export function formatarCnpj(cnpj: string): string {
  const d = cnpj.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : cnpj;
}

/** aaaa-mm-dd → dd/mm/aaaa. */
export function dataCurta(iso: string | null): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : iso;
}

/** dd/mm/aaaa → aaaa-mm-dd (null se a data não existir). */
export function dataDoFormulario(texto: string): string | null {
  const m = texto.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mes, a] = m;
  const data = new Date(Number(a), Number(mes) - 1, Number(d));
  if (data.getFullYear() !== Number(a) || data.getMonth() !== Number(mes) - 1 || data.getDate() !== Number(d)) return null;
  return `${a}-${mes}-${d}`;
}


// ---------- cadastro e função de um membro (migração 20261231120000) ----------

export type DadosDoMembro = Membro & {
  email: string | null;
  cpf: string | null;
  celular: string | null;
  /** Telefone e endereço da conta (migração 20270126120000). */
  telefone: Telefone | null;
  endereco: Endereco | null;
  /** A conta foi criada pela clínica ou pelo Console para ela: a clínica pode mudar telefone e endereço. */
  contaDaClinica: boolean;
  pacientes: number;
  /** Bloqueado por 5 tentativas erradas (até liberadoEm) ou ainda com a senha inicial (sem o 1º acesso). */
  acesso: { bloqueado: boolean; liberadoEm: string | null; senhaInicial: boolean };
};

export async function dadosDoMembro(org: string, usuario: string): Promise<DadosDoMembro> {
  const m = await chamar<Record<string, unknown>>('clinica_dados_membro', { p_org: org, p_usuario: usuario });
  const tel = m.telefone && typeof m.telefone === 'object' ? (m.telefone as Record<string, unknown>) : null;
  const numero = tel ? txt(tel.numero) : '';
  return {
    usuarioId: txt(m.usuario_id),
    nome: txt(m.nome) || '(sem nome)',
    tecnico: m.tecnico === true,
    administrativo: m.administrativo === true,
    profissional: m.profissional === true,
    cuidador: m.cuidador === true,
    vinculoTrabalho: m.vinculo_trabalho === 'clt' || m.vinculo_trabalho === 'pj' ? m.vinculo_trabalho : null,
    conselho: conselhoDe(m.conselho),
    entrouEm: txt(m.entrou_em),
    desligadoEm: txtOuNulo(m.desligado_em),
    email: txtOuNulo(m.email),
    cpf: txtOuNulo(m.cpf),
    celular: numero.length >= 10 ? `(${numero.slice(0, 2)}) ${numero.slice(2, numero.length - 4)}-${numero.slice(-4)}` : numero || null,
    telefone: lerTelefone(m.telefone),
    endereco: lerEndereco(m.endereco),
    contaDaClinica: m.conta_da_clinica === true,
    pacientes: Number(m.pacientes) || 0,
    acesso: (() => {
      const a = m.acesso && typeof m.acesso === 'object' ? (m.acesso as Record<string, unknown>) : {};
      return { bloqueado: a.bloqueado === true, liberadoEm: txtOuNulo(a.liberado_em), senhaInicial: a.senha_inicial === true };
    })(),
  };
}

/** O administrativo troca a função (profissional e/ou cuidador), o vínculo e o conselho. */
export async function mudarMembro(
  org: string,
  usuario: string,
  dados: { profissional: boolean; cuidador: boolean; vinculo: 'clt' | 'pj' | null; conselho: Conselho | null }
): Promise<void> {
  await chamar('clinica_mudar_membro', {
    p_org: org,
    p_usuario: usuario,
    p_profissional: dados.profissional,
    p_cuidador: dados.cuidador,
    p_vinculo_trabalho: dados.vinculo,
    p_conselho: dados.conselho,
  });
}

/**
 * Telefone e endereço de quem a clínica (ou o Console) cadastrou: técnico e
 * administrativo mudam aqui (migração 20270126120000). Quem criou a própria
 * conta muda pelo app.
 */
export async function mudarContatoDoMembro(org: string, usuario: string, telefone: Telefone, endereco: Endereco): Promise<void> {
  await chamar('clinica_mudar_contato_membro', { p_org: org, p_usuario: usuario, p_telefone: telefone, p_endereco: endereco });
}
