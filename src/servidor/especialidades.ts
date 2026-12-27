/**
 * especialidades.ts — as especialidades da equipe da clínica (pedido de
 * 27/12/2026; migrações 20270311120000 e 20270312120000 do cuidado-em-dia).
 *
 * A lista é uma só para todas as clínicas, em texto livre (o Console cadastra e
 * corrige). As especialidades são da pessoa, não do vínculo com a clínica: quem
 * já tem conta chega com as suas, e mudar aqui muda em todas as clínicas dela.
 * Tirar uma especialidade de quem é Cuidador espera a aprovação dele no app
 * (migração 20270314120000): até lá ela continua no cadastro e em `retiradas`.
 * Quem garante que a mesma especialidade não entra duas vezes (acento,
 * maiúscula e espaço não contam) é o banco; o painel sugere o que já existe.
 */
import { chamar } from '@/servidor/cliente';

export const MAX_ESPECIALIDADES = 10;

export type EspecialidadesDaEquipe = {
  /** As especialidades já cadastradas (todas as clínicas), em ordem alfabética (sugestões). */
  lista: string[];
  /** As especialidades de cada pessoa desta clínica, por id da conta. */
  membros: Record<string, string[]>;
  /** As que esta clínica pediu para tirar e o Cuidador ainda não respondeu, por id da conta. */
  retiradas: Record<string, string[]>;
};

export const SEM_ESPECIALIDADES: EspecialidadesDaEquipe = { lista: [], membros: {}, retiradas: {} };

const textos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);

const porPessoa = (v: Record<string, unknown> | undefined) => Object.fromEntries(Object.entries(v ?? {}).map(([id, l]) => [id, textos(l)]));

export async function especialidadesDaEquipe(org: string): Promise<EspecialidadesDaEquipe> {
  const o = await chamar<{ lista?: unknown; membros?: Record<string, unknown>; retiradas?: Record<string, unknown> }>('clinica_especialidades_da_equipe', { p_org: org });
  return { lista: textos(o?.lista), membros: porPessoa(o?.membros), retiradas: porPessoa(o?.retiradas) };
}

/**
 * O administrativo define as especialidades de uma pessoa (lista vazia tira
 * todas). Devolve as que ficaram esperando o Cuidador aprovar para sair.
 */
export async function definirEspecialidades(org: string, usuario: string, especialidades: string[]): Promise<string[]> {
  await chamar('clinica_definir_especialidades', { p_org: org, p_usuario: usuario, p_especialidades: especialidades });
  // Já gravou: não conseguir ler de novo não é erro de gravação.
  const agora = await especialidadesDaEquipe(org).catch(() => SEM_ESPECIALIDADES);
  return agora.retiradas[usuario] ?? [];
}

/** Aviso depois de salvar; vazio = nada ficou esperando. */
export const avisoDeRetirada = (nomes: string[]) =>
  nomes.length === 0 ? '' : ` ${nomes.join(', ')}: só ${nomes.length > 1 ? 'saem' : 'sai'} do cadastro quando o Cuidador aprovar no app Cuidado em Dia.`;
