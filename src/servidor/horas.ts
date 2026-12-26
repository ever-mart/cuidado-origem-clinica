/**
 * horas.ts — Relatório de horas trabalhadas dos cuidadores (relatórios, etapa 3;
 * migração 20270112120000_clinicas_horas_dos_plantoes.sql do Cuidado em Dia).
 *
 * O banco calcula cada plantão uma vez (fila a cada 5 minutos) e a função
 * clinica_horas devolve os plantões da clínica no período, só com horários e
 * nomes (o administrativo também vê). Aqui só se soma e se monta a exportação.
 *
 * Regras (12/12/2026): horas extras aparecem separadas e SOMAM no total;
 * atraso conta acima de 15 min; variações de até 5 min por marcação (10 min no
 * dia) não contam; plantão sem fim informado conta as horas previstas.
 */
import { chamar } from '@/servidor/cliente';

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export type SituacaoDoPlantao = 'aberto' | 'encerrado' | 'encerrado_responsavel';

export type PlantaoCalculado = {
  id: string;
  contrato: string | null;
  paciente: string;
  cuidadorId: string;
  cuidador: string;
  vinculo: 'clt' | 'pj' | null;
  turno: string;
  dia: string;
  previstoInicio: string;
  previstoFim: string;
  entrada: string;
  saida: string | null;
  situacao: SituacaoDoPlantao;
  previstos: number;
  feitos: number | null;
  extras: number;
  atraso: number;
  saidaAntecipada: number;
  total: number;
  atrasou: boolean;
};

function plantaoDe(o: Record<string, unknown>): PlantaoCalculado {
  return {
    id: `${txt(o.pessoa)}|${txt(o.plantao_id)}`,
    contrato: txt(o.contrato) || null,
    paciente: txt(o.paciente) || '(sem nome)',
    cuidadorId: txt(o.cuidador_id),
    cuidador: txt(o.cuidador) || '(sem nome)',
    vinculo: o.vinculo_trabalho === 'clt' || o.vinculo_trabalho === 'pj' ? o.vinculo_trabalho : null,
    turno: txt(o.turno),
    dia: txt(o.dia),
    previstoInicio: txt(o.previsto_inicio),
    previstoFim: txt(o.previsto_fim),
    entrada: txt(o.entrada),
    saida: txt(o.saida) || null,
    situacao: o.situacao === 'encerrado' || o.situacao === 'encerrado_responsavel' ? o.situacao : 'aberto',
    previstos: num(o.minutos_previstos),
    feitos: typeof o.minutos_feitos === 'number' ? o.minutos_feitos : null,
    extras: num(o.minutos_extras),
    atraso: num(o.minutos_atraso),
    saidaAntecipada: num(o.minutos_saida_antecipada),
    total: num(o.minutos_total),
    atrasou: o.atrasou === true,
  };
}

/** Os plantões da clínica que começaram entre os dois dias ("AAAA-MM-DD", inclusive). */
export async function horasDaClinica(org: string, de: string, ate: string): Promise<PlantaoCalculado[]> {
  const lista = await chamar<unknown>('clinica_horas', { p_org: org, p_de: de, p_ate: ate });
  return (Array.isArray(lista) ? (lista as Record<string, unknown>[]) : []).map(plantaoDe);
}

export const semFim = (p: PlantaoCalculado) => p.saida === null;

export type ResumoDoCuidador = {
  cuidadorId: string;
  cuidador: string;
  vinculo: 'clt' | 'pj' | null;
  plantoes: number;
  previstos: number;
  /** Horas normais = total menos as extras. */
  normais: number;
  extras: number;
  total: number;
  atrasos: number;
  semFim: number;
  pacientes: number;
};

export function resumoPorCuidador(lista: PlantaoCalculado[]): ResumoDoCuidador[] {
  const m = new Map<string, ResumoDoCuidador & { _pac: Set<string> }>();
  for (const p of lista) {
    const r =
      m.get(p.cuidadorId) ??
      { cuidadorId: p.cuidadorId, cuidador: p.cuidador, vinculo: p.vinculo, plantoes: 0, previstos: 0, normais: 0, extras: 0, total: 0, atrasos: 0, semFim: 0, pacientes: 0, _pac: new Set<string>() };
    r.plantoes++;
    r.previstos += p.previstos;
    r.extras += p.extras;
    r.total += p.total;
    r.normais += p.total - p.extras;
    if (p.atrasou) r.atrasos++;
    if (semFim(p)) r.semFim++;
    r._pac.add(p.paciente);
    m.set(p.cuidadorId, r);
  }
  return [...m.values()]
    .map(({ _pac, ...r }) => ({ ...r, pacientes: _pac.size }))
    .sort((a, b) => a.cuidador.localeCompare(b.cuidador, 'pt-BR'));
}

export function totaisPorPaciente(lista: PlantaoCalculado[]): { paciente: string; plantoes: number; total: number; extras: number }[] {
  const m = new Map<string, { paciente: string; plantoes: number; total: number; extras: number }>();
  for (const p of lista) {
    const r = m.get(p.paciente) ?? { paciente: p.paciente, plantoes: 0, total: 0, extras: 0 };
    r.plantoes++;
    r.total += p.total;
    r.extras += p.extras;
    m.set(p.paciente, r);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** "12 h 50 min", "45 min", "0 h". */
export function horasTexto(min: number): string {
  const h = Math.floor(Math.abs(min) / 60);
  const m = Math.abs(min) % 60;
  const s = min < 0 ? '−' : '';
  if (!h) return m ? `${s}${m} min` : '0 h';
  return `${s}${h} h${m ? ` ${String(m).padStart(2, '0')} min` : ''}`;
}

/** "12,83" (horas decimais, para a folha de pagamento). */
export const horasDecimais = (min: number) => (Math.round((min / 60) * 100) / 100).toFixed(2).replace('.', ',');

const p2 = (n: number) => String(n).padStart(2, '0');
export const hora = (iso: string) => {
  const d = new Date(iso);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
export const diaTexto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;

export const NOME_DA_SITUACAO: Record<SituacaoDoPlantao, string> = {
  encerrado: 'Encerrado',
  encerrado_responsavel: 'Fim não informado (encerrado pelo responsável)',
  aberto: 'Fim não informado (em aberto)',
};

/** A situação por extenso; a clínica pode ter informado o fim no lugar do cuidador (25/12/2026). */
export const situacaoTexto = (p: PlantaoCalculado) =>
  p.situacao === 'encerrado_responsavel' && p.saida ? 'Encerrado pela clínica' : NOME_DA_SITUACAO[p.situacao];

/** CSV (separador ";", como o Excel em português abre) com um plantão por linha. */
export function csvDosPlantoes(lista: PlantaoCalculado[]): string {
  const cab = ['Cuidador', 'Vínculo', 'Paciente', 'Dia', 'Turno', 'Previsto início', 'Previsto fim', 'Entrada', 'Saída', 'Situação',
    'Horas previstas', 'Horas normais', 'Horas extras', 'Total de horas', 'Atraso (min)', 'Saída antecipada (min)', 'Atrasou (> 15 min)'];
  const cel = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const linhas = lista.map((p) =>
    [
      p.cuidador,
      p.vinculo ? p.vinculo.toUpperCase() : '',
      p.paciente,
      diaTexto(p.dia),
      p.turno,
      hora(p.previstoInicio),
      hora(p.previstoFim),
      `${new Date(p.entrada).toLocaleDateString('pt-BR')} ${hora(p.entrada)}`,
      p.saida ? `${new Date(p.saida).toLocaleDateString('pt-BR')} ${hora(p.saida)}` : '',
      situacaoTexto(p),
      horasDecimais(p.previstos),
      horasDecimais(p.total - p.extras),
      horasDecimais(p.extras),
      horasDecimais(p.total),
      String(p.atraso),
      String(p.saidaAntecipada),
      p.atrasou ? 'sim' : 'não',
    ]
      .map(cel)
      .join(';')
  );
  return '﻿' + [cab.join(';'), ...linhas].join('\r\n');
}

/** Baixa um arquivo no navegador (nada fica guardado). */
export function baixarArquivo(nome: string, conteudo: string, tipo = 'text/csv;charset=utf-8'): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
