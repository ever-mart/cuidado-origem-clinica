/**
 * cliente.ts — a conexão com o Supabase do Cuidado em Dia (o mesmo banco do app).
 *
 * O painel é só online: nenhum dado de saúde fica guardado no navegador. Só a
 * sessão de login (tokens) e o código do aparelho ficam no localStorage, como
 * em qualquer site com login.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL_SERVIDOR = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const CHAVE_PUBLICA = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** O banco de desenvolvimento (mostra a faixa "Desenvolvimento" no topo). */
export const EM_DESENVOLVIMENTO = URL_SERVIDOR.includes('gcgqozvtnazefrzmwpvo');

let cliente: SupabaseClient | null = null;

export function servidor(): SupabaseClient {
  if (!URL_SERVIDOR || !CHAVE_PUBLICA) {
    throw new Error('Servidor não configurado (arquivo .env, ver .env.example).');
  }
  cliente ??= createClient(URL_SERVIDOR, CHAVE_PUBLICA, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'cuidado-origem-clinica' },
  });
  return cliente;
}

/** Mensagem do servidor sem o prefixo técnico "ERRO_APP:". */
export function mensagemDoErro(e: unknown): string {
  const texto =
    e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  const i = texto.indexOf('ERRO_APP:');
  if (i >= 0) return texto.slice(i + 'ERRO_APP:'.length).trim();
  if (/network|fetch/i.test(texto)) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  // Login vencido ou inválido (o Supabase responde em inglês técnico).
  if (/jwt|PGRST30\d|invalid claim|refresh token/i.test(texto)) return 'Sua sessão terminou. Saia e entre de novo.';
  return texto;
}

export async function chamar<T>(funcao: string, parametros?: Record<string, unknown>): Promise<T> {
  const { data, error } = await servidor().rpc(funcao, parametros);
  if (error) throw new Error(mensagemDoErro(error));
  return data as T;
}
