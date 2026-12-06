/**
 * contas.ts — login por CPF e convites pela Edge Function "contas" do Cuidado
 * em Dia (a mesma do app). O CPF vai para a função, que guarda só o código
 * (HMAC); o painel nunca grava CPF.
 */
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { dadosDoAparelho } from '@/servidor/aparelho';
import { servidor } from '@/servidor/cliente';

type Falha = { ok: false; erro: string; restantes?: number; liberado_em?: string; motivo?: string; email?: string };
type Sucesso = { ok: true; sessao?: { access_token: string; refresh_token: string }; resultado?: unknown };

/** O servidor pediu o código enviado por e-mail (navegador novo para a conta). */
export class PrecisaCodigo extends Error {
  constructor(public readonly email: string) {
    super(`Este navegador é novo para a sua conta. Enviamos um código para ${email || 'o seu e-mail'}: digite-o abaixo para entrar.`);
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
    case 'sem_login':
      return 'Sua sessão terminou. Entre de novo.';
    case 'acao':
      return 'O servidor ainda não tem esta função (falta publicar a versão nova da função "contas").';
    case 'mensagem':
      return f.motivo || 'Não foi possível concluir. Tente de novo.';
    default:
      return 'Erro no servidor. Tente de novo em instantes.';
  }
}

async function chamarContas(corpo: Record<string, unknown>): Promise<Sucesso> {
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
    throw new Error(mensagem(r));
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
