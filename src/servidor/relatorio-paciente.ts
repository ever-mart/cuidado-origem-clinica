/**
 * relatorio-paciente.ts — Relatório do paciente (aba Relatórios da página do
 * paciente; proposta de relatórios aprovada em 12/12/2026, etapa 2).
 *
 * Sem função nova no banco: lê o plano de cuidados e os registros do período
 * (e do período anterior, para comparar) por clinica_registros, e faz as contas
 * com as MESMAS regras do app (submódulo vendor/cuidado-em-dia) e do Início do
 * Profissional (indicadores-profissional.ts):
 *  - medicamentos no horário = dose dada até 30 minutos antes ou depois do previsto;
 *  - turno coberto = algum cuidador abriu o plantão daquele turno naquele dia;
 *  - medição fora da faixa = fora da faixa de referência gravada no próprio registro
 *    (a do plano de cuidados no momento da medição).
 * Vale só a versão mais nova de cada registro (registro editado ou corrigido
 * vale a edição), como no app.
 */
import { descreverRecorrencia, lerRecorrencia } from '@/regras/agenda/recorrencia';
import { chaveDoDia, inicioDoDia, somarDias } from '@/regras/agenda/dia';
import { montarOcorrencias, type Ocorrencia, type RegistroDeOcorrencia } from '@/regras/cuidados/ocorrencias';
import { turnosEntre, type TurnoBase } from '@/regras/plantao/janela';
import { montarPendencias } from '@/regras/plantao/pendencias';
import { montarPlantoes, plantoesDoTurno } from '@/regras/plantao/plantoes';
import { agruparSeries, lerMedicao, medicaoFora, type Medicao, type MedicamentoDoRelatorio, type SerieDeMedicoes } from '@/regras/relatorios/consulta';
import { NOMES_DIAS } from '@/regras/turnos/horario';

import { adesaoPorDia, eventosDesde, porcentagem, type Adesao } from '@/servidor/indicadores-profissional';
import { planoDoPaciente, type PlanoCompleto, type Registro } from '@/servidor/paciente-clinico';

const txt = (v: unknown) => (typeof v === 'string' ? v : '');

/** Um intervalo de dias ("AAAA-MM-DD"), com os dois dias incluídos. */
export type Intervalo = { de: string; ate: string };

export function diasDoIntervalo(i: Intervalo): string[] {
  const dias: string[] = [];
  for (let d = i.de; d <= i.ate && dias.length < 800; d = somarDias(d, 1)) dias.push(d);
  return dias;
}

/** O mesmo número de dias, logo antes. */
export function intervaloAnterior(i: Intervalo): Intervalo {
  const n = diasDoIntervalo(i).length;
  return { de: somarDias(i.de, -n), ate: somarDias(i.de, -1) };
}

/** Os últimos `n` dias, até hoje. */
export function ultimosDias(n: number, agora: Date): Intervalo {
  const hoje = chaveDoDia(agora);
  return { de: somarDias(hoje, -(n - 1)), ate: hoje };
}

export type DadosDoRelatorio = { plano: PlanoCompleto; eventos: Registro[] };

/**
 * Lê o plano e os registros do período e do anterior (de uma vez só; trocar de
 * período lê de novo). `anterior` null: sem comparação (ex.: contrato encerrado).
 */
export async function carregarRelatorio(contrato: string, periodo: Intervalo, anterior: Intervalo | null): Promise<DadosDoRelatorio> {
  const desde = inicioDoDia(anterior ? anterior.de : periodo.de);
  const ate = inicioDoDia(somarDias(periodo.ate, 1));
  const [plano, eventos] = await Promise.all([planoDoPaciente(contrato), eventosDesde(contrato, desde, ate)]);
  // Vale a versão mais nova (regra do app): um registro referenciado por outro (edição ou correção) sai.
  const substituidos = new Set(eventos.map((e) => e.referencia).filter(Boolean));
  return { plano, eventos: eventos.filter((e) => !substituidos.has(e.id) && e.tipo !== 'correcao') };
}

// ---------------------------------------------------------------- contas

export type MedicaoComAutor = Medicao & { autor: string };

/** Uma linha do resumo das medições (a pressão vira duas: sistólica e diastólica). */
export type LinhaDoResumo = {
  chave: string;
  titulo: string;
  unidade: string;
  n: number;
  minimo: number;
  maximo: number;
  media: number;
  fora: number;
  /** A medição mais longe da faixa (diferença com sinal). */
  maiorDesvio: { valor: number; quando: string; diferenca: number } | null;
};

export type ObservacaoDePlantao = { id: string; quando: string; autor: string; observacoes: string; recomendacoes: string };

export type Relatorio = {
  periodo: Intervalo;
  anterior: Intervalo | null;
  adesao: Adesao & { pct: number | null; anterior: number | null };
  naoDadas: { total: number; recusas: number; falta: number; outros: number };
  cuidados: { realizados: number; controles: number; naoFeitos: number };
  ocorrencias: { lista: Ocorrencia[]; semAtendimento: number };
  turnos: { previstos: number; cobertos: number };
  pendencias: { abertas: number; maisAntiga: string | null };
  medicoes: { total: number; fora: number; series: SerieDeMedicoes[]; resumo: LinhaDoResumo[]; foraDaFaixa: MedicaoComAutor[] };
  medicamentos: MedicamentoDoRelatorio[];
  plantoes: ObservacaoDePlantao[];
};

const noIntervalo = (iso: string, i: Intervalo) => {
  if (!iso) return false;
  const dia = chaveDoDia(new Date(iso));
  return dia >= i.de && dia <= i.ate;
};

const media = (v: number[]) => v.reduce((t, x) => t + x, 0) / Math.max(1, v.length);
const desvio = (valor: number, f: { minima: number | null; maxima: number | null } | null) =>
  !f ? 0 : f.maxima !== null && valor > f.maxima ? valor - f.maxima : f.minima !== null && valor < f.minima ? valor - f.minima : 0;

function linhaDoResumo(chave: string, titulo: string, unidade: string, pontos: { valor: number; quando: string; fora: boolean; dif: number }[]): LinhaDoResumo {
  const vals = pontos.map((p) => p.valor);
  const pior = pontos.filter((p) => p.dif !== 0).sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif))[0];
  return {
    chave,
    titulo,
    unidade,
    n: pontos.length,
    minimo: Math.min(...vals),
    maximo: Math.max(...vals),
    media: media(vals),
    fora: pontos.filter((p) => p.fora).length,
    maiorDesvio: pior ? { valor: pior.valor, quando: pior.quando, diferenca: pior.dif } : null,
  };
}

const fora = (i: string | null) => i === 'acima' || i === 'abaixo';

export function resumoDasSeries(series: SerieDeMedicoes[]): LinhaDoResumo[] {
  const linhas: LinhaDoResumo[] = [];
  for (const s of series) {
    const pressao = s.medicoes.some((m) => m.diastolica !== null);
    linhas.push(
      linhaDoResumo(
        s.serie,
        pressao ? `${s.titulo} (sistólica)` : s.titulo,
        s.unidade,
        s.medicoes.map((m) => ({ valor: m.valor, quando: m.quando, fora: fora(m.indicador), dif: desvio(m.valor, m.faixa) }))
      )
    );
    if (pressao) {
      const d = s.medicoes.filter((m) => m.diastolica !== null);
      linhas.push(
        linhaDoResumo(
          `${s.serie}-d`,
          `${s.titulo} (diastólica)`,
          s.unidade,
          d.map((m) => ({ valor: m.diastolica as number, quando: m.quando, fora: fora(m.indicadorDiastolica), dif: desvio(m.diastolica as number, m.faixaDiastolica) }))
        )
      );
    }
  }
  return linhas;
}

/** Medicamentos em uso e suspensos no período, com as doses (mesma regra do resumo para a consulta do app). */
function medicamentosDoPeriodo(d: DadosDoRelatorio, i: Intervalo): MedicamentoDoRelatorio[] {
  const deUtc = inicioDoDia(i.de).toISOString();
  const ateUtc = inicioDoDia(somarDias(i.ate, 1)).toISOString();
  const contagem = new Map<string, { dadas: number; naoDadas: number; motivos: Set<string> }>();
  for (const e of d.eventos) {
    if ((e.tipo !== 'medicamento_administrado' && e.tipo !== 'dose_nao_administrada') || !noIntervalo(e.ocorridoEm, i)) continue;
    const id = txt(e.payload.cuidado_id);
    if (!id) continue;
    const c = contagem.get(id) ?? { dadas: 0, naoDadas: 0, motivos: new Set<string>() };
    if (e.tipo === 'medicamento_administrado') c.dadas++;
    else {
      c.naoDadas++;
      if (txt(e.payload.motivo).trim()) c.motivos.add(txt(e.payload.motivo).trim());
    }
    contagem.set(id, c);
  }
  const lista: MedicamentoDoRelatorio[] = [];
  for (const c of d.plano.cuidados) {
    if (c.categoria !== 'medicamento') continue;
    const versoes = d.plano.historico.get(c.registroId) ?? [];
    const criado = versoes.reduce((m, v) => (v.em < m ? v.em : m), c.alteradoEm);
    if (criado >= ateUtc) continue;
    const desativadoEm = c.ativo ? null : c.alteradoEm;
    if (!c.ativo && (!desativadoEm || desativadoEm < deUtc)) continue;
    const r = lerRecorrencia(c.dados);
    const n = contagem.get(c.registroId);
    lista.push({
      id: c.registroId,
      titulo: c.titulo,
      dose: txt(c.dados.dose),
      via: txt(c.dados.via),
      horarios: r ? descreverRecorrencia(r, NOMES_DIAS) : 'sem horário fixo',
      suspensoEm: desativadoEm && desativadoEm < ateUtc ? desativadoEm : null,
      dadas: n?.dadas ?? 0,
      naoDadas: n?.naoDadas ?? 0,
      motivos: n ? [...n.motivos] : [],
    });
  }
  return lista.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

const somar = (a: Adesao, b: Adesao): Adesao => ({ previstas: a.previstas + b.previstas, noHorario: a.noHorario + b.noHorario });

export function montarRelatorio(d: DadosDoRelatorio, periodo: Intervalo, anterior: Intervalo | null, agora: Date): Relatorio {
  const dias = diasDoIntervalo(periodo);
  const diasAnt = anterior ? diasDoIntervalo(anterior) : [];
  const hoje = chaveDoDia(agora);
  const categoriaDe = new Map(d.plano.cuidados.map((c) => [c.registroId, c.categoria]));
  const doPeriodo = d.eventos.filter((e) => noIntervalo(e.ocorridoEm, periodo));

  // Medicamentos no horário (agora e no período anterior).
  const porDia = adesaoPorDia(d, [...diasAnt, ...dias], agora);
  const zero: Adesao = { previstas: 0, noHorario: 0 };
  const adesao = dias.reduce((a, dia) => somar(a, porDia.get(dia) ?? zero), zero);
  const adesaoAnt = diasAnt.reduce((a, dia) => somar(a, porDia.get(dia) ?? zero), zero);

  // Doses de medicamento não dadas, pelo motivo.
  const naoDadas = { total: 0, recusas: 0, falta: 0, outros: 0 };
  let naoFeitos = 0;
  for (const e of doPeriodo) {
    if (e.tipo !== 'dose_nao_administrada') continue;
    const cat = typeof e.payload.categoria === 'string' ? e.payload.categoria : (categoriaDe.get(txt(e.payload.cuidado_id)) ?? 'medicamento');
    if (cat !== 'medicamento') {
      naoFeitos++;
      continue;
    }
    const motivo = txt(e.payload.motivo).toLowerCase();
    naoDadas.total++;
    if (motivo.startsWith('recus')) naoDadas.recusas++;
    else if (motivo.includes('falta')) naoDadas.falta++;
    else naoDadas.outros++;
  }

  // Ocorrências, plantões e pendências (mesmas regras do app).
  const regs: RegistroDeOcorrencia[] = d.eventos.map((e) => ({ id: e.id, tipo: e.tipo, autorId: e.autorId, ocorridoEmUtc: e.ocorridoEm, payload: e.payload, pendenteDeSincronizar: false }));
  const ocorrencias = montarOcorrencias(regs).filter((o) => noIntervalo(o.aconteceuEm || o.registradaEmUtc, periodo));
  const plantoes = montarPlantoes(regs);
  const turnos: TurnoBase[] = d.plano.turnos.map((t) => ({ ...t, id: t.registroId, rotulo: t.horaInicio }));
  const criadoEm = new Map(d.plano.turnos.map((t) => [t.registroId, (d.plano.historico.get(t.registroId) ?? []).reduce((m, v) => (v.em < m ? v.em : m), t.alteradoEm)]));
  const fimDosTurnos = periodo.ate < hoje ? periodo.ate : hoje;
  const cobertura = { previstos: 0, cobertos: 0 };
  for (const t of turnosEntre(turnos, periodo.de, fimDosTurnos)) {
    if (t.inicio.getTime() > agora.getTime()) continue;
    const desde = criadoEm.get(t.turno.id);
    if (desde && t.inicio.getTime() < new Date(desde).getTime()) continue;
    if (chaveDoDia(t.inicio) < periodo.de) continue;
    cobertura.previstos++;
    if (plantoesDoTurno(plantoes, t).length > 0) cobertura.cobertos++;
  }
  const abertas = montarPendencias(regs).filter((p) => p.situacao === 'pendente');

  // Medições.
  const autorDe = new Map(d.eventos.map((e) => [e.id, e.autor]));
  const medicoes = doPeriodo
    .filter((e) => e.tipo === 'medicao_registrada')
    .map((e) => lerMedicao({ id: e.id, ocorridoEmUtc: e.ocorridoEm, payload: e.payload }))
    .filter((m): m is Medicao => m !== null);
  const series = agruparSeries(medicoes);
  const foraDaFaixa = medicoes
    .filter(medicaoFora)
    .map((m) => ({ ...m, autor: autorDe.get(m.id) ?? '' }))
    .sort((a, b) => b.quando.localeCompare(a.quando));

  // Observações dos plantões encerrados no período.
  const obs: ObservacaoDePlantao[] = doPeriodo
    .filter((e) => e.tipo === 'plantao_encerrado' && (txt(e.payload.observacoes).trim() || txt(e.payload.recomendacoes).trim()))
    .map((e) => ({ id: e.id, quando: e.ocorridoEm, autor: e.autor, observacoes: txt(e.payload.observacoes).trim(), recomendacoes: txt(e.payload.recomendacoes).trim() }))
    .sort((a, b) => b.quando.localeCompare(a.quando));

  return {
    periodo,
    anterior,
    adesao: { ...adesao, pct: porcentagem(adesao), anterior: anterior ? porcentagem(adesaoAnt) : null },
    naoDadas,
    cuidados: {
      realizados: doPeriodo.filter((e) => e.tipo === 'cuidado_realizado').length,
      controles: doPeriodo.filter((e) => e.tipo === 'controle_registrado').length,
      naoFeitos,
    },
    ocorrencias: { lista: ocorrencias, semAtendimento: ocorrencias.filter((o) => o.situacao === 'pendente').length },
    turnos: cobertura,
    pendencias: { abertas: abertas.length, maisAntiga: abertas.reduce<string | null>((m, p) => (!m || p.criadaEm < m ? p.criadaEm : m), null) },
    medicoes: { total: medicoes.length, fora: foraDaFaixa.length, series, resumo: resumoDasSeries(series), foraDaFaixa },
    medicamentos: medicamentosDoPeriodo(d, periodo),
    plantoes: obs,
  };
}
