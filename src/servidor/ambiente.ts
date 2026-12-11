/**
 * ambiente.ts — produção ou desenvolvimento (testes), pelo banco do pacote.
 *
 * Os dois ambientes ficam no mesmo domínio (nexxiva.com.br/aplicativos/web/clinica
 * e nexxiva.com.br/aplicativos/dev/clinica) e por isso dividem o mesmo
 * localStorage. As chaves do desenvolvimento levam ".dev" no fim, para o login,
 * o código do aparelho e a clínica escolhida de um não valerem no outro. As da
 * produção ficam como sempre foram (ninguém precisa entrar de novo).
 */
const URL_SERVIDOR = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

/** O banco de desenvolvimento (mostra a faixa "Desenvolvimento" no topo). */
export const EM_DESENVOLVIMENTO = URL_SERVIDOR.includes('gcgqozvtnazefrzmwpvo');

/** Nome de uma chave do localStorage/sessionStorage separado por ambiente. */
export function chaveDoNavegador(nome: string): string {
  return EM_DESENVOLVIMENTO ? `${nome}.dev` : nome;
}
