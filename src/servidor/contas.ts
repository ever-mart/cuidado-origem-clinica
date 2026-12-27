/**
 * contas.ts — login por CPF e convites pela Edge Function "contas" do Cuidado
 * em Dia (a mesma do app). O CPF vai para a função, que guarda só o código
 * (HMAC); o painel nunca grava CPF.
 */
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { lerTelefone } from '@/regras/cadastros/pessoas';
import type { Endereco, Telefone } from '@/regras/campos/mascaras';
import { dadosDoAparelho } from '@/servidor/aparelho';
import { servidor } from '@/servidor/cliente';

type Falha = { ok: false; erro: string; restantes?: number; liberado_em?: string; motivo?: string; email?: string; senha_trocada?: boolean };
type Sucesso = { ok: true; sessao?: { access_token: string; refresh_token: string }; resultado?: unknown; [outro: string]: unknown };

/** O servidor pediu o código enviado por e-mail (navegador novo para a conta). */
export class PrecisaCodigo extends Error {
  constructor(public readonly email: string) {
    super(`Este navegador é novo para a sua conta. Enviamos um código para ${email || 'o seu e-mail'}: digite-o abaixo para entrar.`);
  }
}

/**
 * Sem função de RT, ADM ou PR numa clínica e sem convite aberto para uma delas
 * (migração 20270107120000 do Cuidado em Dia). Vale para quem acabou de criar a
 * conta e ainda não foi convidado, e para cuidadores e familiares, que usam só o app.
 */
export const MSG_SEM_ACESSO_PAINEL =
  'Você ainda não tem acesso ao painel. Para começar a usar, é preciso receber um convite: o responsável técnico e o administrativo são convidados pela Nexxiva, e os coordenadores de cuidados, pela clínica. Quando o convite chegar, entre com o seu CPF e senha. Cuidadores e familiares usam o app Cuidado em Dia.';

/** A conta foi criada, mas ainda não há convite: o painel não abre (nenhuma função liberada). */
export class ContaSemConvite extends Error {
  constructor() {
    super(MSG_SEM_ACESSO_PAINEL);
  }
}

/** "Esqueci a senha": a senha já mudou, mas não deu para entrar em seguida (o motivo vai na mensagem). */
export class SenhaTrocadaSemEntrar extends Error {
  constructor(motivo = 'Entre com o CPF e a nova senha.') {
    super(`Senha trocada! ${motivo}`);
  }
}

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

function hora(iso: string | undefined): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return 'daqui a pouco';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** As mesmas mensagens do app (src/textos/pt-BR.ts → contasServidor). */
function mensagem(f: Falha): string {
  const r = f.restantes ?? 0;
  switch (f.erro) {
    case 'cpf_invalido':
      return 'CPF inválido. Confira os números.';
    case 'senha_vazia':
      return 'Digite a senha.';
    case 'senha':
      return `CPF ou senha incorretos. ${r} ${plural(r, 'tentativa', 'tentativas')} antes do bloqueio de 1 hora.`;
    case 'codigo':
      return `Código incorreto ou vencido. ${r} ${plural(r, 'tentativa', 'tentativas')} antes do bloqueio de 1 hora.`;
    case 'bloqueado':
      return `Muitas tentativas erradas. Por segurança, este CPF está bloqueado até ${hora(f.liberado_em)}.`;
    case 'codigo_vazio':
      return 'Digite o código que chegou por e-mail.';
    case 'email_nao_enviado':
      return 'Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.';
    case 'limite_aparelhos':
      return 'Sua conta chegou ao limite de entradas em aparelhos novos dos últimos 30 dias. Para entrar neste navegador, fale com o Suporte Nexxiva (contato@nexxiva.com.br).';
    case 'sem_acesso_painel':
      return MSG_SEM_ACESSO_PAINEL;
    case 'sem_login':
      return 'Sua sessão terminou. Entre de novo.';
    case 'acao':
      return 'O servidor ainda não tem esta função (falta publicar a versão nova da função "contas").';
    case 'cpf_existe':
      return 'Este CPF já tem conta no Cuidado em Dia: envie só o convite.';
    case 'email_existe':
      return 'Este e-mail já é usado por outra conta. Use outro e-mail.';
    case 'email':
      return 'E-mail inválido.';
    case 'nome':
      return 'Digite o nome completo.';
    case 'senha_curta':
      return 'A senha precisa ter pelo menos 6 letras ou números.';
    case 'senha_atual':
      return 'A senha atual não confere.';
    case 'senha_igual':
      return 'A nova senha é igual à atual. Escolha outra.';
    case 'email_igual':
      return 'Este já é o e-mail da sua conta.';
    case 'sem_senha_inicial':
      return 'Sua senha já foi trocada. Entre de novo com a senha nova.';
    case 'dados':
      return 'Confira o celular informado.';
    case 'mensagem':
      return f.motivo || 'Não foi possível concluir. Tente de novo.';
    default:
      return 'Erro no servidor. Tente de novo em instantes.';
  }
}

export async function chamarContas(corpo: Record<string, unknown>, trocas: Partial<Record<string, string>> = {}): Promise<Sucesso> {
  let resposta;
  try {
    resposta = await servidor().functions.invoke('contas', { body: corpo });
  } catch {
    throw new Error('Sem conexão com a internet. O painel precisa de internet.');
  }
  const { data, error } = resposta;
  if (error) {
    if (error instanceof FunctionsFetchError) throw new Error('Sem conexão com a internet. O painel precisa de internet.');
    if (error instanceof FunctionsHttpError && (error.context as Response | undefined)?.status === 404) {
      throw new Error('O servidor ainda não tem a função "contas".');
    }
    throw new Error('Erro no servidor. Tente de novo em instantes.');
  }
  const r = data as Sucesso | Falha | null;
  if (!r || typeof r !== 'object') throw new Error('Erro no servidor. Tente de novo em instantes.');
  if (!r.ok) {
    if (r.erro === 'codigo_aparelho') throw new PrecisaCodigo(r.email ?? '');
    const texto = trocas[r.erro] ?? mensagem(r);
    if (r.senha_trocada) throw new SenhaTrocadaSemEntrar(texto);
    throw new Error(texto);
  }
  return r;
}

/** Entra com CPF e senha. `codigo` = o código do e-mail, quando o servidor pediu. */
export async function entrar(cpf: string, senha: string, codigo = ''): Promise<void> {
  const r = await chamarContas({ acao: 'entrar', cpf, senha, aparelho: dadosDoAparelho(), codigo_aparelho: codigo });
  if (!r.sessao) throw new Error('Erro no servidor. Tente de novo em instantes.');
  const { error } = await servidor().auth.setSession(r.sessao);
  if (error) throw new Error('Erro no servidor. Tente de novo em instantes.');
}

/** "Esqueci a senha": pede o código por e-mail (a mesma ação do app). Não diz se o CPF tem conta. */
export async function pedirCodigoDeSenha(cpf: string): Promise<void> {
  await chamarContas({ acao: 'recuperar', cpf });
}

/**
 * Código do e-mail + nova senha: troca a senha (vale também no app) e já entra.
 * Se a senha mudou mas o painel não abriu, lança SenhaTrocadaSemEntrar.
 */
export async function redefinirSenha(cpf: string, codigo: string, senha: string): Promise<void> {
  const r = await chamarContas({ acao: 'redefinir', cpf, codigo, senha, aparelho: dadosDoAparelho() });
  if (!r.sessao) throw new SenhaTrocadaSemEntrar();
  const { error } = await servidor().auth.setSession(r.sessao);
  if (error) throw new SenhaTrocadaSemEntrar();
}

/**
 * Criar conta pelo painel: a mesma ação "criar" do app (mesma conta do Cuidado
 * em Dia). Depois de criar, a função "contas" confere se a pessoa pode usar o
 * painel: com convite aberto de RT, ADM ou PR, já volta a sessão e o Início
 * mostra o convite para aceitar. Sem convite, a conta fica criada, mas o painel
 * não abre (erro "sem_acesso_painel" → ContaSemConvite).
 */
export async function criarConta(dados: {
  cpf: string;
  nome: string;
  email: string;
  senha: string;
  telefone: { ddi: string; numero: string; whatsapp: boolean } | null;
  endereco: object;
}): Promise<'entrou' | 'entrar_de_novo'> {
  let r: Sucesso;
  try {
    r = await chamarContas(
      { acao: 'criar', ...dados, aparelho: dadosDoAparelho() },
      { cpf_existe: 'Este CPF já tem conta no Cuidado em Dia. Volte e entre com o CPF e a senha (se esqueceu a senha, use "Esqueci a senha").' }
    );
  } catch (e) {
    if (e instanceof Error && e.message === MSG_SEM_ACESSO_PAINEL) throw new ContaSemConvite();
    throw e;
  }
  if (!r.sessao) return 'entrar_de_novo';
  const { error } = await servidor().auth.setSession(r.sessao);
  return error ? 'entrar_de_novo' : 'entrou';
}

export type FuncaoNaClinica = 'profissional' | 'cuidador';

/** O administrativo convida profissionais e cuidadores pelo CPF. */
export async function convidarParaClinica(dados: {
  clinica: string;
  cpf: string;
  nome: string;
  funcoes: FuncaoNaClinica[];
  vinculo: 'clt' | 'pj';
  conselho: { sigla: string; uf: string; numero: string } | null;
}): Promise<{ temConta: boolean }> {
  const r = await chamarContas({ acao: 'convidar_clinica', ...dados });
  const resultado = (r.resultado ?? {}) as { tem_conta?: boolean };
  return { temConta: resultado.tem_conta === true };
}

// ------------------------------------------------ pacientes (etapa 4)

type Consulta = { existe?: boolean; nome?: string | null; tem_contrato?: boolean; limite?: boolean; liberado_em?: string };

/** As consultas de CPF da clínica têm limite (20 por hora por pessoa). */
function conferirLimite(o: Consulta) {
  if (!o.limite) return;
  const hora = o.liberado_em ? new Date(o.liberado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'daqui a pouco';
  throw new Error(`Muitas consultas de CPF na última hora. Tente de novo às ${hora}.`);
}

/** Passo 1 do "Novo contrato": o CPF já usa o Cuidado em Dia? Só volta o primeiro nome com asteriscos. */
export async function verificarCpfDoPaciente(clinica: string, cpf: string): Promise<{ existe: boolean; temContrato: boolean; nome: string | null }> {
  const r = await chamarContas({ acao: 'verificar_paciente_clinica', clinica, cpf });
  const o = (r.resultado ?? {}) as Consulta;
  conferirLimite(o);
  return { existe: o.existe === true, temContrato: o.tem_contrato === true, nome: typeof o.nome === 'string' ? o.nome : null };
}

/** CPF de um familiar: já tem conta no Cuidado em Dia? Só volta o primeiro nome com asteriscos ("Jorge ****"). */
export async function nomeDaConta(clinica: string, cpf: string): Promise<{ existe: boolean; nome: string | null }> {
  const r = await chamarContas({ acao: 'nome_conta_clinica', clinica, cpf });
  const o = (r.resultado ?? {}) as Consulta;
  conferirLimite(o);
  return { existe: o.existe === true, nome: typeof o.nome === 'string' ? o.nome : null };
}

/**
 * O que aconteceu com o e-mail do convite (migração 20270226120000). O convite
 * vale no app em qualquer caso.
 *  - sem_conta: o CPF ainda não tem conta, e a clínica não tem o e-mail da pessoa;
 *  - limite: a cota de envios acabou;
 *  - sem_configuracao: faltam os segredos da Resend na função "contas";
 *  - sem_resposta: a função "contas" publicada ainda não manda este e-mail.
 */
export type EnvioDoConvite = 'enviado' | 'sem_conta' | 'limite' | 'sem_configuracao' | 'falhou' | 'sem_resposta';
const ENVIOS: EnvioDoConvite[] = ['enviado', 'sem_conta', 'limite', 'sem_configuracao', 'falhou'];
export const lerEnvioDoConvite = (v: unknown): EnvioDoConvite => (ENVIOS.includes(v as EnvioDoConvite) ? (v as EnvioDoConvite) : 'sem_resposta');

/** O que vai em todo pedido que convida um familiar: mandar o e-mail, com o link deste painel. */
export const comEmailDoConvite = () => ({ enviar_email: true, painel: basePainel() });

/** Uma frase sobre o e-mail do convite, para os avisos. */
export function fraseDoEnvio(e: EnvioDoConvite): string {
  switch (e) {
    case 'enviado':
      return 'O convite foi enviado por e-mail.';
    case 'sem_conta':
      return 'Este CPF ainda não tem conta, então não há e-mail para enviar: avise a pessoa para criar a conta no app com este CPF.';
    case 'limite':
      return 'O e-mail não saiu: o limite de envios foi atingido. Avise a pessoa ou reenvie amanhã.';
    default:
      return 'O e-mail não saiu: avise a pessoa por outro canal ou reenvie mais tarde.';
  }
}

/** Trocar o familiar responsável (antes de o contrato começar): o convite anterior deixa de valer. */
export async function trocarFamiliarIndicado(contrato: string, cpf: string, nome: string): Promise<EnvioDoConvite> {
  const r = await chamarContas({ acao: 'convidar_familiar_clinica', contrato, cpf, nome, ...comEmailDoConvite() });
  return lerEnvioDoConvite(r.email);
}

/**
 * Reenviar um convite da família em aberto, com o CPF corrigido ou o mesmo: o
 * convite anterior é apagado e nasce um novo, com prazo de 30 dias.
 */
export async function reenviarConviteDoFamiliarEditado(convite: string, cpf: string, nome: string): Promise<{ email: EnvioDoConvite }> {
  const r = await chamarContas({ acao: 'reenviar_convite_familiar_clinica', convite, cpf, nome, ...comEmailDoConvite() });
  return { email: lerEnvioDoConvite(r.email) };
}

// ------------------------------------------------ cadastro de membros (migração 20261231120000)

/** conviteAberto = convite já enviado; cadastrado = cadastro na equipe aguardando paciente (migração 20270126120000). */
export type PessoaPeloCpf =
  | { existe: false; conviteAberto: boolean; cadastrado: boolean }
  | { existe: true; membro: true; usuarioId: string; nome: string; email: string | null }
  | { existe: true; membro: false; nome: string; email: string | null; conviteAberto: boolean; cadastrado: boolean; /** Do cadastro central da pessoa (migração 20270312120000). */ especialidades: string[] };

/** O CPF tem conta? Já é da clínica? (técnico e administrativo; conta no limite de consultas de CPF) */
export async function pessoaNaClinica(clinica: string, cpf: string): Promise<PessoaPeloCpf> {
  const r = await chamarContas({ acao: 'pessoa_clinica', clinica, cpf });
  const o = (r.resultado ?? {}) as Record<string, unknown>;
  if (o.limite) {
    throw new Error(`Muitas consultas de CPF na última hora. Tente de novo às ${hora(typeof o.liberado_em === 'string' ? o.liberado_em : undefined)}.`);
  }
  const s = (v: unknown) => (typeof v === 'string' ? v : null);
  if (o.existe !== true) return { existe: false, conviteAberto: o.convite_aberto === true, cadastrado: o.cadastrado === true };
  if (o.membro === true) return { existe: true, membro: true, usuarioId: s(o.usuario_id) ?? '', nome: s(o.nome) ?? '', email: s(o.email) };
  return {
    existe: true,
    membro: false,
    nome: s(o.nome) ?? '',
    email: s(o.email),
    conviteAberto: o.convite_aberto === true,
    cadastrado: o.cadastrado === true,
    especialidades: Array.isArray(o.especialidades) ? o.especialidades.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** Quem ainda não tem conta: o administrativo cadastra (com a senha inicial) e já convida. */
export async function cadastrarMembro(dados: {
  clinica: string;
  cpf: string;
  nome: string;
  email: string;
  celular: string;
  senha: string;
  funcoes: FuncaoNaClinica[];
  vinculo: 'clt' | 'pj';
  conselho: { sigla: string; uf: string; numero: string } | null;
}): Promise<void> {
  await chamarContas({
    acao: 'cadastrar_membro_clinica',
    clinica: dados.clinica,
    cpf: dados.cpf,
    nome: dados.nome,
    email: dados.email,
    telefone: { ddi: '55', numero: dados.celular.replace(/\D/g, ''), whatsapp: true },
    senha: dados.senha,
    funcoes: dados.funcoes,
    vinculo: dados.vinculo,
    conselho: dados.conselho,
  });
}

// ------------------------------------------------ cadastro na equipe sem convite (migração 20270126120000)

/** Uma pessoa da equipe: no formulário ou numa linha da planilha. */
export type PessoaDaEquipeNova = {
  cpf: string;
  nome: string;
  email: string;
  celular: string;
  endereco: Endereco | null;
  funcoes: FuncaoNaClinica[];
  vinculo: 'clt' | 'pj';
  conselho: { sigla: string; uf: string; numero: string } | null;
};

function corpoDaPessoa(p: PessoaDaEquipeNova): Record<string, unknown> {
  return {
    cpf: p.cpf,
    nome: p.nome,
    email: p.email,
    telefone: { ddi: '55', numero: p.celular.replace(/\D/g, ''), whatsapp: true },
    endereco: p.endereco,
    funcoes: p.funcoes,
    vinculo: p.vinculo,
    conselho: p.conselho,
  };
}

/**
 * O link de primeiro acesso que saiu no cadastro (migração 20270209120000):
 * o servidor já mandou o e-mail (emailEnviado) e o painel mostra o link para
 * mandar também pelo WhatsApp. null = a pessoa já tinha conta (entra com a
 * senha de sempre).
 */
export type AcessoNoCadastro = { url: string; expiraEm: Date; email: string | null; emailEnviado: boolean };

function lerAcessoNoCadastro(v: unknown): AcessoNoCadastro | null {
  const o = (v ?? null) as Record<string, unknown> | null;
  if (!o || typeof o.token !== 'string' || !o.token) return null;
  const expira = new Date(typeof o.expira_em === 'string' ? o.expira_em : Date.now() + 7 * 86400_000);
  return { url: enderecoDoLink(o.token), expiraEm: expira, email: typeof o.email === 'string' ? o.email : null, emailEnviado: o.email_enviado === true };
}

/**
 * Cadastra a pessoa na equipe (cuidador e/ou profissional): ela já entra na
 * clínica, sem convite (migração 20270209120000). Sem conta: cria a conta com
 * os dados, sem senha no painel; o servidor gera o link de primeiro acesso
 * (7 dias) e manda o e-mail. Com conta: só o cadastro na clínica (nome,
 * e-mail e senha ficam como a pessoa deixou), e o servidor avisa por e-mail
 * (avisoPorEmail). Quem cuida de quem é a escala.
 */
export async function cadastrarNaEquipe(
  clinica: string,
  pessoa: PessoaDaEquipeNova
): Promise<{ contaNova: boolean; usuarioId: string | null; acesso: AcessoNoCadastro | null; avisoPorEmail: boolean }> {
  const r = (await chamarContas({ acao: 'cadastrar_na_equipe_clinica', clinica, acesso: 'link', painel: basePainel(), ...corpoDaPessoa(pessoa) })) as Sucesso & {
    conta_nova?: boolean;
    usuario_id?: unknown;
    acesso?: unknown;
    aviso_por_email?: boolean;
  };
  return { contaNova: r.conta_nova === true, usuarioId: typeof r.usuario_id === 'string' ? r.usuario_id : null, acesso: lerAcessoNoCadastro(r.acesso), avisoPorEmail: r.aviso_por_email === true };
}

/** Situação de um CPF da planilha na clínica. */
export type SituacaoDoCpf = 'invalido' | 'repetido' | 'membro' | 'cadastrado' | 'convidado' | 'livre';
const SITUACOES: SituacaoDoCpf[] = ['invalido', 'repetido', 'membro', 'cadastrado', 'convidado', 'livre'];

/** Confere os CPFs da planilha no servidor, na mesma ordem (até 500). */
export async function conferirCpfsDaEquipe(clinica: string, cpfs: string[]): Promise<SituacaoDoCpf[]> {
  const r = (await chamarContas({ acao: 'conferir_equipe_clinica', clinica, cpfs })) as Sucesso & { situacoes?: unknown };
  const lista = Array.isArray(r.situacoes) ? r.situacoes : [];
  return cpfs.map((_, i) => (SITUACOES.includes(lista[i] as SituacaoDoCpf) ? (lista[i] as SituacaoDoCpf) : 'invalido'));
}

export type ResultadoDaLinha = { ok: true; contaNova: boolean; usuarioId: string | null; acesso: AcessoNoCadastro | null; avisoPorEmail: boolean } | { ok: false; motivo: string };
export const LOTE_DA_PLANILHA = 20;

/**
 * Cadastra até 20 pessoas da planilha, sem senha (migração 20270209120000):
 * cada pessoa nova recebe o link de primeiro acesso por e-mail, e quem já
 * tinha conta, um aviso de que entrou na equipe. Devolve o
 * resultado de cada uma, na ordem.
 */
export async function importarLoteDaEquipe(clinica: string, pessoas: PessoaDaEquipeNova[]): Promise<ResultadoDaLinha[]> {
  const r = (await chamarContas({
    acao: 'importar_equipe_clinica',
    clinica,
    acesso: 'link',
    painel: basePainel(),
    linhas: pessoas.map(corpoDaPessoa),
  })) as Sucesso & { resultados?: unknown };
  const lista = Array.isArray(r.resultados) ? (r.resultados as Record<string, unknown>[]) : [];
  return pessoas.map((_, i) => {
    const x = lista[i];
    if (x?.ok === true) return { ok: true, contaNova: x.conta_nova === true, usuarioId: typeof x.usuario_id === 'string' ? x.usuario_id : null, acesso: lerAcessoNoCadastro(x.acesso), avisoPorEmail: x.aviso_por_email === true };
    return { ok: false, motivo: x ? mensagem({ ok: false, erro: String(x.erro ?? 'mensagem'), motivo: typeof x.motivo === 'string' ? x.motivo : undefined }) : 'Sem resposta do servidor.' };
  });
}

/** Nova senha inicial para um membro com o acesso bloqueado ou sem o 1º acesso (administrativo). */
export async function novaSenhaInicialDoMembro(clinica: string, usuario: string, senha: string): Promise<void> {
  await chamarContas({ acao: 'senha_inicial_membro_clinica', clinica, usuario, senha });
}

/**
 * Perfil: troca o e-mail da conta, confirmando a senha (a mesma ação do app).
 * O login continua pelo CPF; o e-mail novo passa a receber os códigos.
 */
export async function trocarEmail(email: string, senhaAtual: string): Promise<string> {
  const r = await chamarContas({ acao: 'trocar_email', email, senha: senhaAtual });
  // O login guardado ainda tem o e-mail antigo: renova.
  await servidor().auth.refreshSession().catch(() => undefined);
  return typeof r.email === 'string' ? r.email : email.trim().toLowerCase();
}

/**
 * Perfil: troca a senha, confirmando a atual (vale também no app). Se a senha
 * mudou mas o painel não continuou aberto, lança SenhaTrocadaSemEntrar.
 */
export async function trocarSenha(senhaAtual: string, senha: string): Promise<void> {
  const r = await chamarContas({ acao: 'trocar_senha', senha_atual: senhaAtual, senha, aparelho: dadosDoAparelho() });
  if (!r.sessao) throw new SenhaTrocadaSemEntrar();
  const { error } = await servidor().auth.setSession(r.sessao);
  if (error) throw new SenhaTrocadaSemEntrar();
}

/** 1º acesso com a senha inicial: a pessoa escolhe a dela (mesma ação do app). */
export async function trocarSenhaInicial(senha: string): Promise<void> {
  const r = await chamarContas({ acao: 'trocar_senha_inicial', senha, aparelho: dadosDoAparelho() });
  // O servidor já entra com a senha nova e devolve a sessão: a pessoa segue direto.
  if (r.sessao) {
    const { error } = await servidor().auth.setSession(r.sessao);
    if (!error) return;
  }
  await servidor().auth.signOut({ scope: 'local' }).catch(() => undefined);
  throw new Error('Senha trocada! Entre com o CPF e a senha nova.');
}

/** Senha inicial forte (12 letras e números, sem os parecidos como 0/O e 1/l). */
export function gerarSenhaInicial(): string {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(11);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => letras[b % letras.length]).join('') + '7';
}

// ------------------------------------------------ busca por CPF nas listas (migração 20270203120000)

/** Os ids das listas que têm este CPF: membros e cadastros/convites da Equipe, e contratos (paciente ou familiar). */
export type AchadosPeloCpf = { usuarios: string[]; convites: string[]; contratos: string[] };

export async function buscarPorCpf(clinica: string, cpf: string): Promise<AchadosPeloCpf> {
  const r = await chamarContas({ acao: 'buscar_cpf_clinica', clinica, cpf: cpf.replace(/\D/g, '') });
  const o = (r.resultado ?? {}) as Record<string, unknown>;
  if (o.limite) {
    throw new Error(`Muitas consultas de CPF na última hora. Tente de novo às ${hora(typeof o.liberado_em === 'string' ? o.liberado_em : undefined)}.`);
  }
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { usuarios: ids(o.usuarios), convites: ids(o.convites), contratos: ids(o.contratos) };
}

// ------------------------------------------------ link de primeiro acesso (migração 20270207120000)

/**
 * O endereço deste painel (sem a barra do fim): o de produção
 * (/aplicativos/web/clinica) ou o de testes (/aplicativos/dev/clinica).
 */
export function basePainel(): string {
  if (Platform.OS === 'web' && typeof globalThis.location !== 'undefined') {
    const pasta = /\/aplicativos\/(web|dev)\/clinica/.exec(globalThis.location.pathname)?.[0] ?? '/aplicativos/web/clinica';
    return `${globalThis.location.origin}${pasta}`;
  }
  return 'https://nexxiva.com.br/aplicativos/web/clinica';
}

/** Onde a pessoa abre o link: a página "primeiro-acesso" deste painel. */
function enderecoDoLink(token: string): string {
  return `${basePainel()}/primeiro-acesso?c=${encodeURIComponent(token)}`;
}

export type LinkDePrimeiroAcesso = {
  url: string;
  /** Até quando o link vale (7 dias desde a migração 20270209120000). */
  expiraEm: Date;
  /** O servidor mandou o e-mail com o link (precisa dos segredos da Resend na função "contas"). */
  emailEnviado: boolean;
  nome: string;
  email: string | null;
  telefone: Telefone | null;
  /** CPF completo (é o usuário do login). */
  cpf: string | null;
};

/**
 * Gera (ou reenvia) o link de primeiro acesso (técnico ou administrativo) de
 * quem tem conta criada pela clínica e ainda não fez o 1º acesso, e o servidor
 * manda o e-mail. Vale 7 dias; o link anterior da pessoa deixa de valer.
 */
export async function linkDePrimeiroAcesso(clinica: string, usuario: string): Promise<LinkDePrimeiroAcesso> {
  const r = await chamarContas({ acao: 'link_primeiro_acesso_clinica', clinica, usuario, enviar_email: true, painel: basePainel() });
  const s = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const token = s(r.token);
  if (!token) throw new Error('O servidor ainda não tem esta função (falta publicar a versão nova da função "contas").');
  const expira = new Date(s(r.expira_em) ?? Date.now() + 7 * 86400_000);
  return {
    url: enderecoDoLink(token),
    expiraEm: expira,
    emailEnviado: r.email_enviado === true,
    nome: s(r.nome) ?? '',
    email: s(r.email),
    telefone: lerTelefone(r.telefone),
    cpf: s(r.cpf),
  };
}

export type SituacaoDoLink =
  | { situacao: 'valido'; nome: string; clinica: string; expiraEm: Date | null }
  | { situacao: 'vencido' | 'usado' | 'invalido' };

/** A página do link: ainda vale? */
export async function conferirLinkDePrimeiroAcesso(token: string): Promise<SituacaoDoLink> {
  const r = await chamarContas({ acao: 'primeiro_acesso_conferir', token });
  if (r.situacao === 'valido') {
    const exp = typeof r.expira_em === 'string' ? new Date(r.expira_em) : null;
    return { situacao: 'valido', nome: typeof r.nome === 'string' ? r.nome : '', clinica: typeof r.clinica === 'string' ? r.clinica : '', expiraEm: exp };
  }
  return { situacao: r.situacao === 'vencido' || r.situacao === 'usado' ? r.situacao : 'invalido' };
}

/** A pessoa cria a senha dela pelo link. */
export async function usarLinkDePrimeiroAcesso(token: string, senha: string): Promise<void> {
  await chamarContas({ acao: 'primeiro_acesso_usar', token, senha });
}
