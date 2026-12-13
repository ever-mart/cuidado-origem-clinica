/**
 * eficiencia.ts — eficiência dos cuidadores e da clínica (relatórios, etapa 4;
 * migração 20270113120000 do cuidado-em-dia).
 *
 * - resumoDaEficiencia: card do Início (técnico, administrativo e profissional).
 * - eficienciaDaClinica: Relatórios › Eficiência (técnico; profissional só com
 *   os cuidadores dos pacientes da equipe dele).
 * As notas são calculadas no servidor (a cada 5 min e todo dia às 03:00).
 */
import type { Tom } from '@/tema/tokens';

import { chamar } from './cliente';

export type Classificacao = 'excelente' | 'bom' | 'atencao' | 'critico';
export const NOMES_CLASSIFICACAO: Record<Classificacao, string> = { excelente: 'Excelente', bom: 'Bom', atencao: 'Atenção', critico: 'Crítico' };
export const TOM_DA_CLASSIFICACAO: Record<Classificacao, Tom> = { excelente: 'sucesso', bom: 'info', atencao: 'atencao', critico: 'perigo' };

export const COMPONENTES = ['cuidados', 'pontualidade', 'registro', 'encerramento', 'pendencias'] as const;
export type Componente = (typeof COMPONENTES)[number];
export const NOMES_COMPONENTE: Record<Componente, string> = {
  cuidados: 'Cuidados no horário',
  pontualidade: 'Pontualidade',
  registro: 'Registro na hora',
  encerramento: 'Encerramento',
  pendencias: 'Pendências resolvidas',
};
export type Componentes = Partial<Record<Componente, number | null>>;

export type ResumoDaEficiencia = {
  indice: number | null;
  estrelas: number | null;
  classificacao: Classificacao | null;
  cuidadores: number;
  plantoes: number;
  calculado_em: string | null;
  antes: number | null;
  atencao: number;
  critico: number;
};

export type PontoDoHistorico = { dia: string; indice: number | null };
export type ItemQuePerdeu = { componente: Componente; titulo: string; quando: string; minutos: number | null; nota: number; paciente: string };

export type CuidadorNaEficiencia = {
  usuario_id: string;
  nome: string;
  vinculo_trabalho: string | null;
  plantoes: number;
  indice: number | null;
  estrelas: number | null;
  classificacao: Classificacao | null;
  componentes: Componentes;
  geral: { indice: number | null; estrelas: number | null; plantoes: number } | null;
  historico: (PontoDoHistorico & { componentes: Componentes })[];
  perdeu: ItemQuePerdeu[];
};

export type EficienciaDaClinica = {
  minimo_plantoes: number;
  janela_dias: number;
  clinica: { indice: number | null; estrelas: number | null; classificacao: Classificacao | null; cuidadores: number; plantoes: number; calculado_em: string } | null;
  historico_clinica: PontoDoHistorico[];
  cuidadores: CuidadorNaEficiencia[];
};

export function resumoDaEficiencia(org: string): Promise<ResumoDaEficiencia> {
  return chamar<ResumoDaEficiencia>('clinica_eficiencia_resumo', { p_org: org });
}

export async function eficienciaDaClinica(org: string, meses = 3): Promise<EficienciaDaClinica> {
  const r = await chamar<EficienciaDaClinica>('clinica_eficiencia', { p_org: org, p_meses: meses });
  return { ...r, historico_clinica: r.historico_clinica ?? [], cuidadores: r.cuidadores ?? [] };
}

export const notaBR = (v: number | null | undefined) => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));

