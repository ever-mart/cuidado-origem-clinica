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

type Falha = { ok: false; erro: string; restantes?: number; liberado_em?: string; motivo?: string; email?: string };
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
  'Você ainda não tem acesso ao painel. Para começar a usar, é preciso receber um convite: o responsável técnico e o administrativo são convidados pela Nexxiva, e os profissionais de saúde, pela clínica. Quando o convite chegar, entre com o seu CPF e senha. Cuidadores e familiares usam o app Cuidado em Dia.';

/** A conta foi criada, mas ainda não há convite: o painel não abre (nenhuma função liberada). */
export class ContaSemConvite extends Error {
  constructor() {
    super(MSG_SEM_ACESSO_PAINEL);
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
    throw new Error(trocas[r.erro] ?? mensagem(r));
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
      { cpf_existe: 'Este CPF já tem conta no Cuidado em Dia. Volte e entre com o CPF e a senha (se esqueceu a senha, troque pelo app).' }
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

/** Trocar o familiar indicado (antes de o contrato começar): o convite anterior deixa de valer. */
export async function trocarFamiliarIndicado(contrato: string, cpf: string, nome: string): Promise<void> {
  await chamarContas({ acao: 'convidar_familiar_clinica', contrato, cpf, nome });
}

/**
 * Reenviar um convite da família em aberto, com o CPF corrigido ou o mesmo: o
 * convite anterior é apagado e nasce um novo, com prazo de 30 dias.
 */
export async function reenviarConviteDoFamiliarEditado(convite: string, cpf: string, nome: string): Promise<{ temConta: boolean }> {
  const r = await chamarContas({ acao: 'reenviar_convite_familiar_clinica', convite, cpf, nome });
  return { temConta: (r.resultado as { tem_conta?: boolean } | undefined)?.tem_conta === true };
}

// ------------------------------------------------ cadastro de membros (migração 20261231120000)

/** conviteAberto = convite já enviado; cadastrado = cadastro na equipe aguardando paciente (migração 20270126120000). */
export type PessoaPeloCpf =
  | { existe: false; conviteAberto: boolean; cadastrado: boolean }
  | { existe: true; membro: true; usuarioId: string; nome: string; email: string | null }
  | { existe: true; membro: false; nome: string; email: string | null; conviteAberto: boolean; cadastrado: boolean };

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
  return { existe: true, membro: false, nome: s(o.nome) ?? '', email: s(o.email), conviteAberto: o.convite_aberto === true, cadastrado: o.cadastrado === true };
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
 * Cadastra a pessoa na equipe, sem convite. Sem conta: cria a conta com os
 * dados e a senha inicial. Com conta: só o cadastro na clínica (nome, e-mail
 * e senha ficam como a pessoa deixou). Profissional: o convite sai quando o
 * responsável técnico põe a pessoa na equipe de um paciente. Cuidador (só a
 * função cuidador): já entra na clínica, sem convite (migração 20270207120000);
 * quem cuida de quem é a escala.
 */
export async function cadastrarNaEquipe(clinica: string, pessoa: PessoaDaEquipeNova, senha: string): Promise<{ contaNova: boolean; usuarioId: string | null }> {
  const r = (await chamarContas({ acao: 'cadastrar_na_equipe_clinica', clinica, senha, ...corpoDaPessoa(pessoa) })) as Sucesso & { conta_nova?: boolean; usuario_id?: unknown };
  return { contaNova: r.conta_nova === true, usuarioId: typeof r.usuario_id === 'string' ? r.usuario_id : null };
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

export type ResultadoDaLinha = { ok: true; contaNova: boolean } | { ok: false; motivo: string };
export const LOTE_DA_PLANILHA = 20;

/** Cadastra até 20 pessoas da planilha com a mesma senha inicial; devolve o resultado de cada uma, na ordem. */
export async function importarLoteDaEquipe(clinica: string, pessoas: PessoaDaEquipeNova[], senha: string): Promise<ResultadoDaLinha[]> {
  const r = (await chamarContas({
    acao: 'importar_equipe_clinica',
    clinica,
    senha,
    linhas: pessoas.map(corpoDaPessoa),
  })) as Sucesso & { resultados?: unknown };
  const lista = Array.isArray(r.resultados) ? (r.resultados as Record<string, unknown>[]) : [];
  return pessoas.map((_, i) => {
    const x = lista[i];
    if (x?.ok === true) return { ok: true, contaNova: x.conta_nova === true };
    return { ok: false, motivo: x ? mensagem({ ok: false, erro: String(x.erro ?? 'mensagem'), motivo: typeof x.motivo === 'string' ? x.motivo : undefined }) : 'Sem resposta do servidor.' };
  });
}

/** Nova senha inicial para um membro com o acesso bloqueado ou sem o 1º acesso (administrativo). */
export async function novaSenhaInicialDoMembro(clinica: string, usuario: string, senha: string): Promise<void> {
  await chamarContas({ acao: 'senha_inicial_membro_clinica', clinica, usuario, senha });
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

// ------------------------------------------------ dados de acesso ao entrar no paciente (migração 20270203120000)

/** Os dados de acesso de quem acabou de entrar (ou ser convidado) na equipe de um paciente. */
export type DadosDeAcessoDaPessoa = {
  ok: boolean;
  /** Mensagem quando não deu certo para esta pessoa. */
  motivo: string | null;
  /** 'convite' = recebeu o convite agora (ou já tinha); 'membro' = já era da clínica. */
  tipo: 'convite' | 'membro';
  temConta: boolean;
  nome: string;
  email: string | null;
  telefone: Telefone | null;
  /** CPF completo (o usuário do login), só quando a senha inicial foi criada agora. */
  cpf: string | null;
  /** Nova senha inicial (conta criada pela clínica, ainda sem o 1º acesso); senão null. */
  senha: string | null;
};

/**
 * Depois de "Adicionar N pessoas" na equipe do paciente (responsável técnico):
 * uma resposta por pessoa, na mesma ordem. Para conta criada pela clínica e
 * ainda sem o 1º acesso, o servidor troca a senha inicial pela gerada aqui (a
 * senha não fica guardada, então a do cadastro deixa de valer).
 */
export async function dadosDeAcessoDaEquipe(
  clinica: string,
  contrato: string,
  pessoas: { convite: string | null; usuario: string | null }[]
): Promise<DadosDeAcessoDaPessoa[]> {
  const senhas = pessoas.map(() => gerarSenhaInicial());
  const r = (await chamarContas({
    acao: 'dados_de_acesso_equipe_clinica',
    clinica,
    contrato,
    pessoas: pessoas.map((p, i) => ({ convite: p.convite, usuario: p.usuario, senha: senhas[i] })),
  })) as Sucesso & { resultados?: unknown };
  const lista = Array.isArray(r.resultados) ? (r.resultados as Record<string, unknown>[]) : [];
  const s = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return pessoas.map((_, i) => {
    const x = lista[i] ?? {};
    const ok = x.ok === true;
    return {
      ok,
      motivo: ok ? null : x.ok === false ? mensagem({ ok: false, erro: String(x.erro ?? 'mensagem'), motivo: s(x.motivo) ?? undefined }) : 'Sem resposta do servidor.',
      tipo: x.tipo === 'membro' ? 'membro' : 'convite',
      temConta: x.tem_conta === true,
      nome: s(x.nome) ?? '',
      email: s(x.email),
      telefone: lerTelefone(x.telefone),
      cpf: s(x.cpf),
      senha: s(x.senha),
    };
  });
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

/** Onde a pessoa abre o link: a página "primeiro-acesso" deste painel. */
function enderecoDoLink(token: string): string {
  const base =
    Platform.OS === 'web' && typeof globalThis.location !== 'undefined'
      ? `${globalThis.location.origin}/aplicativos/web/clinica`
      : 'https://nexxiva.com.br/aplicativos/web/clinica';
  return `${base}/primeiro-acesso?c=${encodeURIComponent(token)}`;
}

export type LinkDePrimeiroAcesso = {
  url: string;
  /** Até quando o link vale (24 horas). */
  expiraEm: Date;
  nome: string;
  email: string | null;
  telefone: Telefone | null;
  /** CPF completo (é o usuário do login). */
  cpf: string | null;
};

/**
 * Gera o link de primeiro acesso (técnico ou administrativo) de quem tem conta
 * criada pela clínica e ainda não fez o 1º acesso. Vale 24 horas; o link
 * anterior da pessoa deixa de valer.
 */
export async function linkDePrimeiroAcesso(clinica: string, usuario: string): Promise<LinkDePrimeiroAcesso> {
  const r = await chamarContas({ acao: 'link_primeiro_acesso_clinica', clinica, usuario });
  const s = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const token = s(r.token);
  if (!token) throw new Error('O servidor ainda não tem esta função (falta publicar a versão nova da função "contas").');
  const expira = new Date(s(r.expira_em) ?? Date.now() + 24 * 3600_000);
  return { url: enderecoDoLink(token), expiraEm: expira, nome: s(r.nome) ?? '', email: s(r.email), telefone: lerTelefone(r.telefone), cpf: s(r.cpf) };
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
