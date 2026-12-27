/**
 * especialidades.ts — as especialidades da equipe da clínica (pedido de
 * 27/12/2026; migrações 20270311120000 e 20270312120000 do cuidado-em-dia).
 *
 * A lista é uma só para todas as clínicas, em texto livre (o Console cadastra e
 * corrige). As especialidades são da pessoa, não do vínculo com a clínica: quem
 * já tem conta chega com as suas, e mudar aqui muda em todas as clínicas dela.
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
};

export const SEM_ESPECIALIDADES: EspecialidadesDaEquipe = { lista: [], membros: {} };

const textos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);

export async function especialidadesDaEquipe(org: string): Promise<EspecialidadesDaEquipe> {
  const o = await chamar<{ lista?: unknown; membros?: Record<string, unknown> }>('clinica_especialidades_da_equipe', { p_org: org });
  return { lista: textos(o?.lista), membros: Object.fromEntries(Object.entries(o?.membros ?? {}).map(([id, v]) => [id, textos(v)])) };
}

/** O administrativo define as especialidades de uma pessoa (lista vazia apaga). */
export async function definirEspecialidades(org: string, usuario: string, especialidades: string[]): Promise<void> {
  await chamar('clinica_definir_especialidades', { p_org: org, p_usuario: usuario, p_especialidades: especialidades });
}
