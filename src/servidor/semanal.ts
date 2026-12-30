/**
 * semanal.ts — Relatório semanal para a família (relatórios, etapa 5; migração
 * 20270114120000 do cuidado-em-dia).
 *
 * Em linguagem simples:
 *  - A semana vai de segunda a domingo. O painel monta o relatório de cada
 *    paciente com as MESMAS contas do relatório do paciente (relatorio-paciente.ts).
 *  - O RT (ou o profissional da equipe) revisa, escreve um recado e envia. O que
 *    vai para a família é guardado como foi revisado (conteudo, com a página pronta).
 *  - Não entram: nomes dos cuidadores, eficiência, horas e observações internas
 *    dos plantões.
 *  - Entram (30/12/2026) as visitas de supervisão feitas na semana: o mesmo resumo
 *    que a família recebe depois de cada visita (migração 20270329120000).
 */
import { chaveDoDia, gerarDosesDoDia, somarDias } from '@/regras/agenda/dia';
import { medicaoFora, type SerieDeMedicoes } from '@/regras/relatorios/consulta';

import { chamar } from './cliente';
import { cuidadosParaAgenda } from './indicadores-profissional';
import { carregarRelatorio, montarRelatorio, type DadosDoRelatorio, type Intervalo, type Relatorio } from './relatorio-paciente';

// ---------------------------------------------------------------- semanas

/** A segunda-feira da semana de um dia ("AAAA-MM-DD"). */
export function segundaDaSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00`);
  const dow = (d.getDay() + 6) % 7; // segunda = 0
  return somarDias(dia, -dow);
}

export const semanaDe = (segunda: string): Intervalo => ({ de: segunda, ate: somarDias(segunda, 6) });

/** As últimas semanas (a passada primeiro, depois esta e as anteriores). */
export function semanasParaEscolher(agora: Date, quantas = 5): { rotulo: string; valor: string }[] {
  const esta = segundaDaSemana(chaveDoDia(agora));
  const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const lista = [{ rotulo: `Semana passada (${ddmm(somarDias(esta, -7))})`, valor: somarDias(esta, -7) }, { rotulo: `Esta semana (${ddmm(esta)})`, valor: esta }];
  for (let i = 2; i < quantas; i++) lista.push({ rotulo: `Semana de ${ddmm(somarDias(esta, -7 * i))}`, valor: somarDias(esta, -7 * i) });
  return lista;
}

// ---------------------------------------------------------------- banco

export type SituacaoDoSemanal = 'pendente' | 'rascunho' | 'enviado';
export const NOMES_SITUACAO_SEMANAL: Record<SituacaoDoSemanal, string> = { pendente: 'Para revisar', rascunho: 'Rascunho', enviado: 'Enviado' };

export type LinhaDoSemanal = {
  contrato: string;
  paciente: string;
  estado: string;
  situacao: SituacaoDoSemanal;
  recado: string;
  salvo_em: string | null;
  enviado_em: string | null;
  enviado_por: string;
};

export type SemanalSalvo = { situacao: 'rascunho' | 'enviado'; recado: string; conteudo: ConteudoSemanal | null; salvo_em: string; enviado_em: string | null; enviado_por: string };

export function semanaisDaClinica(org: string, segunda: string): Promise<LinhaDoSemanal[]> {
  return chamar<LinhaDoSemanal[]>('clinica_semanais', { p_org: org, p_semana: segunda }).then((l) => l ?? []);
}

export function semanalSalvo(contrato: string, segunda: string): Promise<SemanalSalvo | null> {
  return chamar<SemanalSalvo | null>('clinica_semanal', { p_contrato: contrato, p_semana: segunda });
}

export function salvarSemanal(contrato: string, segunda: string, recado: string, conteudo: ConteudoSemanal | null, enviar: boolean) {
  return chamar<{ situacao: string; enviado_em: string | null; avisados: number }>('clinica_salvar_semanal', {
    p_contrato: contrato,
    p_semana: segunda,
    p_recado: recado,
    p_conteudo: conteudo,
    p_enviar: enviar,
  });
}

// ---------------------------------------------------------------- conteúdo

/** O que a família recebe (versão 1). O app mostra os campos e usa "html" para o PDF. */
export type ConteudoSemanal = {
  versao: 1;
  semana: Intervalo;
  paciente: string;
  clinica: string;
  recado: string;
  numeros: {
    /** % de doses dadas até 30 min do horário (null = sem doses previstas). */
    medicamentosNoHorario: number | null;
    dosesPrevistas: number;
    dosesNoHorario: number;
    cuidadosRealizados: number;
    turnosPrevistos: number;
    turnosCobertos: number;
    ocorrencias: number;
  };
  medicoes: { titulo: string; unidade: string; total: number; dentro: number; semFaixa: boolean; frase: string; svg: string }[];
  /** Ocorrências e mudanças nos medicamentos, em frases curtas. */
  aconteceu: { quando: string; texto: string }[];
  /** Consultas agendadas na semana seguinte. */
  proxima: { quando: string; texto: string }[];
  /** Visitas de supervisão feitas na semana (o resumo da família). Opcional: relatórios antigos não têm. */
  visitas?: VisitaDaSemana[];
  /** A página pronta (a mesma da revisão), para o PDF no app. */
  html: string;
};

/** Uma visita de supervisão feita na semana, como vai para a família. */
export type VisitaDaSemana = {
  feita_em: string;
  visitante: string;
  funcao: string;
  emergencia: boolean;
  blocos: { secao: string; titulo: string; tom: string; valor: string | null; texto: string | null }[];
  orientacoes: { texto: string; prazo: string | null }[];
};

export type DadosDoSemanal = { dados: DadosDoRelatorio; relatorio: Relatorio; visitas: VisitaDaSemana[] };

/** As visitas feitas na semana. Sem a migração 20270329120000 no banco: nenhuma (o relatório sai sem elas). */
async function visitasDaSemana(contrato: string, semana: Intervalo): Promise<VisitaDaSemana[]> {
  try {
    const l = await chamar<Record<string, unknown>[]>('clinica_visitas_da_semana', { p_contrato: contrato, p_de: semana.de, p_ate: semana.ate });
    const txt = (v: unknown) => (typeof v === 'string' ? v : '');
    const lista = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
    return (l ?? []).map((v) => ({
      feita_em: txt(v.feita_em),
      visitante: txt(v.visitante),
      funcao: txt(v.funcao),
      emergencia: v.emergencia === true,
      blocos: lista(v.blocos).map((b) => ({ secao: txt(b.secao), titulo: txt(b.titulo), tom: txt(b.tom) || 'neutro', valor: txt(b.valor) || null, texto: txt(b.texto) || null })),
      orientacoes: lista(v.orientacoes).map((o) => ({ texto: txt(o.texto), prazo: txt(o.prazo) || null })),
    }));
  } catch {
    return [];
  }
}

export async function carregarSemanal(contrato: string, segunda: string, agora: Date): Promise<DadosDoSemanal> {
  const semana = semanaDe(segunda);
  const [dados, visitas] = await Promise.all([carregarRelatorio(contrato, semana, null), visitasDaSemana(contrato, semana)]);
  return { dados, relatorio: montarRelatorio(dados, semana, null, agora), visitas };
}

const curto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function fraseDaSerie(s: SerieDeMedicoes): { total: number; dentro: number; semFaixa: boolean; frase: string } {
  const total = s.medicoes.length;
  const semFaixa = s.medicoes.every((m) => m.indicador === 'sem_referencia' && (m.indicadorDiastolica === null || m.indicadorDiastolica === 'sem_referencia'));
  const dentro = s.medicoes.filter((m) => !medicaoFora(m)).length;
  const nome = s.titulo.charAt(0).toLowerCase() + s.titulo.slice(1);
  const frase = semFaixa
    ? `${total} ${total === 1 ? 'medição' : 'medições'} de ${nome} (sem faixa de referência no plano).`
    : dentro === total
      ? `${s.titulo} ficou dentro da faixa em todas as ${total} ${total === 1 ? 'medição' : 'medições'}.`
      : `${s.titulo} ficou dentro da faixa em ${dentro} de ${total} ${total === 1 ? 'medição' : 'medições'}.`;
  return { total, dentro, semFaixa, frase };
}

/**
 * Monta o conteúdo da semana (sem a página; ver htmlDoSemanal).
 * `svgDaSerie` desenha o gráfico pequeno de cada medição.
 */
export function montarSemanal(
  { dados, relatorio: r, visitas }: DadosDoSemanal,
  ctx: { paciente: string; clinica: string; recado: string; segunda: string },
  svgDaSerie: (s: SerieDeMedicoes) => string
): Omit<ConteudoSemanal, 'html'> {
  const semana = semanaDe(ctx.segunda);
  const noPeriodo = (iso: string) => {
    const d = chaveDoDia(new Date(iso));
    return d >= semana.de && d <= semana.ate;
  };

  const aconteceu: { quando: string; texto: string }[] = [];
  for (const o of r.ocorrencias.lista) {
    const desc = o.descricao.trim();
    aconteceu.push({ quando: o.aconteceuEm || o.registradaEmUtc, texto: `Ocorrência: ${o.titulo}${desc ? ` — ${curto(desc, 180)}` : ''}${o.situacao === 'atendida' ? ' (atendida)' : ''}` });
  }
  // Medicamentos novos (primeira versão na semana) e suspensos na semana.
  for (const c of dados.plano.cuidados) {
    if (c.categoria !== 'medicamento') continue;
    const versoes = dados.plano.historico.get(c.registroId) ?? [];
    const criado = versoes.reduce((m, v) => (v.em < m ? v.em : m), c.alteradoEm);
    if (c.ativo && noPeriodo(criado)) aconteceu.push({ quando: criado, texto: `Medicamento novo no plano: ${c.titulo}` });
  }
  for (const m of r.medicamentos) if (m.suspensoEm && noPeriodo(m.suspensoEm)) aconteceu.push({ quando: m.suspensoEm, texto: `Medicamento suspenso: ${m.titulo}` });
  aconteceu.sort((a, b) => a.quando.localeCompare(b.quando));

  // Consultas da semana seguinte (agenda do plano).
  const consultas = cuidadosParaAgenda(dados.plano, ['consulta']);
  const proxima: { quando: string; texto: string }[] = [];
  for (let i = 1; i <= 7; i++) {
    for (const d of gerarDosesDoDia(consultas, somarDias(semana.ate, i))) {
      if (d.semHorario) continue;
      proxima.push({ quando: d.instante.toISOString(), texto: d.titulo });
    }
  }

  return {
    versao: 1,
    semana,
    paciente: ctx.paciente,
    clinica: ctx.clinica,
    recado: ctx.recado.trim(),
    numeros: {
      medicamentosNoHorario: r.adesao.pct,
      dosesPrevistas: r.adesao.previstas,
      dosesNoHorario: r.adesao.noHorario,
      cuidadosRealizados: r.cuidados.realizados + r.cuidados.controles,
      turnosPrevistos: r.turnos.previstos,
      turnosCobertos: r.turnos.cobertos,
      ocorrencias: r.ocorrencias.lista.length,
    },
    medicoes: r.medicoes.series.map((s) => ({ titulo: s.titulo, unidade: s.unidade, ...fraseDaSerie(s), svg: svgDaSerie(s) })),
    aconteceu,
    proxima,
    ...(visitas.length ? { visitas } : {}),
  };
}
