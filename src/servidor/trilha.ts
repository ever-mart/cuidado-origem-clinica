/**
 * trilha.ts — os números da trilha do paciente (assistente do Clínicas, fase 1;
 * decisões do Everson em 26/12/2026).
 *
 * O banco (migração 20270304120000 do Cuidado em Dia, função clinica_trilha)
 * devolve só contagens: profissionais e cuidadores na equipe de cada paciente,
 * cuidados ativos do plano (migração 20270309120000), turnos ativos e, para o técnico e o administrativo, quantos
 * cuidadores e profissionais a clínica tem cadastrados. As etapas são montadas
 * em componentes/trilha/etapas.ts.
 */
import { chamar } from '@/servidor/cliente';

export type NumerosDoContrato = {
  profissionaisNaEquipe: number;
  cuidadoresNaEquipe: number;
  /** null enquanto o banco não tem a migração 20270309120000. */
  cuidadosAtivos: number | null;
  turnosAtivos: number;
};

export type NumerosDaTrilha = {
  /** null para o profissional (ele não vê a equipe da clínica). */
  cuidadoresCadastrados: number | null;
  profissionaisCadastrados: number | null;
  /** Só os contratos vivos que a pessoa logada pode ver. */
  contratos: Map<string, NumerosDoContrato>;
};

const numero = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const talvez = (v: unknown) => (v === null || v === undefined ? null : numero(v));

export async function lerTrilha(org: string): Promise<NumerosDaTrilha> {
  const r = (await chamar<Record<string, unknown>>('clinica_trilha', { p_org: org })) ?? {};
  const contratos = new Map<string, NumerosDoContrato>();
  for (const o of Array.isArray(r.contratos) ? (r.contratos as Record<string, unknown>[]) : []) {
    const id = typeof o.contrato === 'string' ? o.contrato : '';
    if (!id) continue;
    contratos.set(id, {
      profissionaisNaEquipe: numero(o.profissionais_na_equipe),
      cuidadoresNaEquipe: numero(o.cuidadores_na_equipe),
      cuidadosAtivos: talvez(o.cuidados_ativos),
      turnosAtivos: numero(o.turnos_ativos),
    });
  }
  return { cuidadoresCadastrados: talvez(r.cuidadores_cadastrados), profissionaisCadastrados: talvez(r.profissionais_cadastrados), contratos };
}
