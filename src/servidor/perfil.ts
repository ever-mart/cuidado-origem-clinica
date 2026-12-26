/**
 * perfil.ts — os dados cadastrais de quem está no painel (a mesma conta e as
 * mesmas funções do app Cuidado em Dia). O e-mail e a senha mudam pela função
 * "contas" (contas.ts), porque pedem a senha atual.
 */
import { contaParaSalvar, lerDadosConta, type DadosConta } from '@/regras/cadastros/pessoas';
import { chamar } from '@/servidor/cliente';

/** null = conta antiga, de antes do login por CPF (não tem dados cadastrais). */
export async function buscarMeusDados(): Promise<DadosConta | null> {
  const bruto = await chamar<unknown>('meus_dados');
  return bruto === null ? null : lerDadosConta(bruto);
}

/** Salva nome, celular e endereço. Devolve o nome como ficou. */
export async function salvarMeusDados(dados: DadosConta): Promise<string> {
  const limpo = contaParaSalvar(dados);
  await chamar<null>('salvar_meus_dados', { p_nome: limpo.nome, p_telefone: limpo.telefone ?? {}, p_endereco: limpo.endereco });
  return limpo.nome;
}
