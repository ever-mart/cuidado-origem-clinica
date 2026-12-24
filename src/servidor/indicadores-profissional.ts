/**
 * indicadores-profissional.ts — Início do Profissional Responsável (aprovado em
 * 09/12/2026): os números de todos os pacientes em que ele é profissional da
 * equipe, para Hoje, 7 dias ou 30 dias.
 *
 * Ao abrir, lê o plano de cuidados e os registros de cada paciente pelas funções
 * que o painel já usa (clinica_registros). Depois, a cada aviso ao vivo, busca só
 * o que chegou desde a última leitura e só dos pacientes que mudaram
 * (atualizarPacientesDoProfissional). Tudo fica só na memória da tela. Faz as
 * contas com as MESMAS regras do app (agenda do dia, plantões, ocorrências,
 * pendências e estoque), vindas do submódulo.
 *
 * Definições combinadas:
 *  - dose "no horário" = dada até 30 minutos antes ou depois do previsto;
 *  - dose prevista conta só depois do horário (as que ainda vão acontecer não entram);
 *  - turno "coberto" = algum cuidador abriu o plantão daquele turno naquele dia.
 */
import { chaveDoDia, gerarDosesDoDia, inicioDoDia, montarSituacaoDoDia, somarDias, type CuidadoParaAgenda, type DoseDoDia, type RegistroDaDose } from '@/regras/agenda/dia';
import { montarOcorrencias, type RegistroDeOcorrencia } from '@/regras/cuidados/ocorrencias';
import { lerControleDeEstoque } from '@/regras/cuidados/estoque';
import { MODELOS_DE_MEDICAO } from '@/regras/cuidados/medicoes';
import type { CategoriaCuidado } from '@/regras/cuidados/tipos';
import { turnosEntre, type TurnoBase } from '@/regras/plantao/janela';
import { montarPendencias } from '@/regras/plantao/pendencias';
import { montarPlantoes, plantoesDoTurno, type RegistroDePlantao } from '@/regras/plantao/plantoes';
import { previsaoDoFim } from '@/regras/relatorios/estoque';
import { equipeDoPaciente, lerPlano, LIMITE_DE_REGISTROS, montarPlanoCompleto, registrosDoPaciente, registrosNovos, type LeituraDoPlano, type PlanoCompleto, type Registro } from '@/servidor/paciente-clinico';
import { nomeDoPaciente, type Paciente } from '@/servidor/pacientes';

export const TOLERANCIA_MINUTOS = 30;
export type Periodo = 'hoje' | '7' | '30';
export const DIAS_DO_PERIODO: Record<Periodo, number> = { hoje: 1, '7': 7, '30': 30 };

/** Tudo o que foi lido de um paciente (uma vez; trocar o período não lê de novo). */
export type DadosDoPaciente = {
  paciente: Paciente;
  nome: string;
  plano: PlanoCompleto;
  eventos: Registro[];
  /** Desde quando eu estou na equipe deste paciente. */
  euDesde: string | null;
  /** O que veio do servidor, para juntar as novidades sem ler tudo de novo. */
  leitura: { eventos: Registro[]; plano: LeituraDoPlano; recebidoAte: number | null };
};

/** Os eventos desde uma data (até `limite`, se houver), em lotes de 1000 (o máximo de clinica_registros). */
export async function eventosDesde(contrato: string, desde: Date, limite: Date | null = null): Promise<Registro[]> {
  const todos = new Map<string, Registro>();
  let ate: Date | null = limite;
  for (let i = 0; i < 30; i++) {
    const lote = await registrosDoPaciente(contrato, { desde, ate });
    for (const r of lote) todos.set(r.id, r);
    if (lote.length < LIMITE_DE_REGISTROS) break;
    const maisAntigo = lote[lote.length - 1].ocorridoEm;
    if (lote.every((r) => r.ocorridoEm === maisAntigo)) break;
    ate = new Date(new Date(maisAntigo).getTime() + 1);
  }
  return [...todos.values()];
}

const inicioDaLeitura = () => inicioDoDia(somarDias(chaveDoDia(new Date()), -89));

/**
 * Volta um pouco na busca das novidades: cobre registros gravados ao mesmo tempo
 * que a leitura anterior. O que vier repetido é descartado pelo id.
 */
const FOLGA_MS = 5 * 60_000;

/** A hora em que o último registro lido chegou ao servidor (relógio do servidor). */
function ultimoRecebido(...listas: Registro[][]): number | null {
  let ultimo: number | null = null;
  for (const lista of listas) {
    for (const r of lista) {
      const t = r.recebidoEm ? new Date(r.recebidoEm).getTime() : NaN;
      if (!Number.isNaN(t) && (ultimo === null || t > ultimo)) ultimo = t;
    }
  }
  return ultimo;
}

function montarDados(paciente: Paciente, eventos: Registro[], plano: LeituraDoPlano, euDesde: string | null, recebidoAte: number | null): DadosDoPaciente {
  // Registros corrigidos não contam (vale a correção).
  const corrigidos = new Set(eventos.filter((e) => e.tipo === 'correcao' && e.referencia).map((e) => e.referencia));
  return {
    paciente,
    nome: nomeDoPaciente(paciente),
    plano: montarPlanoCompleto(plano),
    eventos: eventos.filter((e) => !corrigidos.has(e.id)),
    euDesde,
    leitura: { eventos, plano, recebidoAte },
  };
}

async function carregarPaciente(p: Paciente, eu: string): Promise<DadosDoPaciente> {
  const [plano, eventos, equipe] = await Promise.all([lerPlano(p.contrato), eventosDesde(p.contrato, inicioDaLeitura()), equipeDoPaciente(p.contrato).catch(() => null)]);
  const euDesde = equipe?.equipe.find((x) => x.usuarioId === eu)?.desde ?? null;
  return montarDados(p, eventos, plano, euDesde, ultimoRecebido(eventos, plano.cadastros, plano.doses));
}

export async function carregarPacientesDoProfissional(pacientes: Paciente[], eu: string): Promise<DadosDoPaciente[]> {
  return Promise.all(pacientes.map((p) => carregarPaciente(p, eu)));
}

const CADASTROS = new Set<string>(['cuidado_salvo', 'turno_salvo', 'ajustes_salvos']);
/** Da mais nova para a mais antiga, como o servidor entrega. */
const maisNovosPrimeiro = (a: Registro, b: Registro) => new Date(b.ocorridoEm).getTime() - new Date(a.ocorridoEm).getTime();

/** Junta as novidades ao que já foi lido. Sem novidade, devolve o mesmo objeto. */
export async function juntarNovidades(d: DadosDoPaciente, chegaram: Registro[]): Promise<DadosDoPaciente> {
  const { eventos, plano, recebidoAte } = d.leitura;
  const conhecidos = new Set([...eventos, ...plano.cadastros, ...plano.doses].map((r) => r.id));
  const novos = chegaram.filter((r) => !conhecidos.has(r.id));
  if (!novos.length) return d;

  const desde = inicioDaLeitura().getTime();
  const todos = [...novos, ...eventos].filter((r) => new Date(r.ocorridoEm).getTime() >= desde).sort(maisNovosPrimeiro);

  let planoNovo = plano;
  if (novos.some((r) => CADASTROS.has(r.tipo))) {
    // Mudou um cuidado, turno ou ajuste: a contagem do estoque pode ter mudado; lê o plano de novo.
    planoNovo = await lerPlano(d.paciente.contrato);
  } else if (plano.contagemDesde !== null) {
    const contagem = new Date(plano.contagemDesde).getTime();
    const doses = novos.filter((r) => r.tipo === 'medicamento_administrado' && new Date(r.ocorridoEm).getTime() >= contagem);
    // O mesmo limite da leitura completa.
    if (doses.length) planoNovo = { ...plano, doses: [...doses, ...plano.doses].sort(maisNovosPrimeiro).slice(0, LIMITE_DE_REGISTROS) };
  }
  return montarDados(d.paciente, todos, planoNovo, d.euDesde, Math.max(recebidoAte ?? 0, ultimoRecebido(novos) ?? 0) || null);
}

/**
 * Atualiza só os pacientes de `contratos` com o que chegou desde a última leitura
 * (null = confere todos). Servidor sem a função nova, ou novidade demais: lê
 * aquele paciente inteiro, como antes.
 */
export async function atualizarPacientesDoProfissional(dados: DadosDoPaciente[], contratos: string[] | null, eu: string): Promise<DadosDoPaciente[]> {
  return Promise.all(
    dados.map(async (d) => {
      if (contratos && !contratos.includes(d.paciente.contrato)) return d;
      const ate = d.leitura.recebidoAte;
      const novos = ate === null ? null : await registrosNovos(d.paciente.contrato, new Date(ate - FOLGA_MS));
      return novos ? juntarNovidades(d, novos) : carregarPaciente(d.paciente, eu);
    })
  );
}

// ---------------------------------------------------------------- contas

const TIPOS_DE_CUIDADO = new Set([
  'medicamento_administrado',
  'dose_nao_administrada',
  'medicao_registrada',
  'cuidado_realizado',
  'controle_registrado',
  'ocorrencia_registrada',
  'ocorrencia_atendida',
  'pendencia_criada',
  'pendencia_resolvida',
  'plantao_iniciado',
  'plantao_encerrando',
  'plantao_retomado',
  'plantao_encerrado',
]);

const txt = (v: unknown) => (typeof v === 'string' ? v : '');

export function cuidadosParaAgenda(plano: PlanoCompleto, categorias?: CategoriaCuidado[]): CuidadoParaAgenda[] {
  return plano.cuidados
    .filter((c) => !categorias || categorias.includes(c.categoria))
    .map((c) => ({ id: c.registroId, categoria: c.categoria, titulo: c.titulo, dados: c.dados, ativo: c.ativo }));
}

export function registrosDasDoses(eventos: Registro[]): RegistroDaDose[] {
  return eventos
    .filter((e) => (e.tipo === 'medicamento_administrado' || e.tipo === 'medicao_registrada' || e.tipo === 'cuidado_realizado' || e.tipo === 'dose_nao_administrada') && txt(e.payload.horario_previsto))
    .map((e) => ({
      eventoId: e.id,
      tipo: e.tipo,
      autorId: e.autorId,
      ocorridoEmUtc: e.ocorridoEm,
      cuidadoId: txt(e.payload.cuidado_id),
      marca: txt(e.payload.horario_previsto),
      payload: e.payload,
      pendenteDeSincronizar: false,
    }));
}

/** Os dias do período, do mais antigo para hoje ("AAAA-MM-DD"). */
export function diasDoPeriodo(n: number, agora: Date, deslocamento = 0): string[] {
  const hoje = chaveDoDia(agora);
  return Array.from({ length: n }, (_, i) => somarDias(hoje, i - n + 1 - deslocamento));
}

export type Adesao = { previstas: number; noHorario: number };
const somar = (a: Adesao, b: Adesao): Adesao => ({ previstas: a.previstas + b.previstas, noHorario: a.noHorario + b.noHorario });
export const porcentagem = (a: Adesao) => (a.previstas ? Math.round((a.noHorario / a.previstas) * 100) : null);

/** Doses de medicamento previstas (já passadas) e dadas no horário, por dia. */
export function adesaoPorDia(d: Pick<DadosDoPaciente, 'plano' | 'eventos'>, dias: string[], agora: Date): Map<string, Adesao> {
  const meds = cuidadosParaAgenda(d.plano, ['medicamento']);
  const regs = registrosDasDoses(d.eventos).filter((r) => r.tipo === 'medicamento_administrado' || r.tipo === 'dose_nao_administrada');
  // Uma dose só conta a partir de quando o medicamento foi cadastrado (a primeira versão dele).
  const criadoEm = new Map(d.plano.cuidados.map((c) => [c.registroId, new Date((d.plano.historico.get(c.registroId) ?? []).reduce((m, v) => (v.em < m ? v.em : m), c.alteradoEm)).getTime()]));
  const mapa = new Map<string, Adesao>();
  for (const dia of dias) {
    const doses = gerarDosesDoDia(meds, dia).filter((x) => !x.semHorario && x.instante.getTime() <= agora.getTime() && x.instante.getTime() >= (criadoEm.get(x.cuidadoId) ?? 0));
    let noHorario = 0;
    for (const x of montarSituacaoDoDia(doses, regs, agora)) {
      if (x.situacao === 'feita' && x.registro && Math.abs(new Date(x.registro.ocorridoEmUtc).getTime() - x.instante.getTime()) <= TOLERANCIA_MINUTOS * 60_000) noHorario++;
    }
    mapa.set(dia, { previstas: doses.length, noHorario });
  }
  return mapa;
}

const noPeriodo = (iso: string, dias: string[]) => {
  if (!iso) return false;
  const dia = chaveDoDia(new Date(iso));
  return dia >= dias[0] && dia <= dias[dias.length - 1];
};

export type AlertaDoPaciente = { texto: string; tom: 'perigo' | 'atencao'; peso: number };

export type LinhaDoPaciente = {
  contrato: string;
  pessoa: string | null;
  nome: string;
  adesao: number | null;
  alertas: AlertaDoPaciente[];
  ultimoRegistro: string | null;
};

export type ItemDaAgenda = { contrato: string; paciente: string; titulo: string; categoria: CategoriaCuidado; instante: Date; atrasado: boolean };

export type Indicadores = {
  pacientes: number;
  dias: string[];
  adesao: Adesao & { pct: number | null; anterior: number | null };
  adesaoPorDia: { dia: string; previstas: number; noHorario: number; pct: number | null }[];
  naoDadas: { total: number; recusas: number; falta: number; outros: number; maisDe: { nome: string; n: number } | null };
  medicoes: { total: number; fora: number; porTipo: { nome: string; n: number }[]; pacientes: number };
  ocorrencias: { total: number; porTitulo: { nome: string; n: number }[]; semAtendimento: number };
  estoque: { total: number; primeiro: { titulo: string; paciente: string; dias: number | null } | null };
  consultas: { contrato: string; titulo: string; paciente: string; instante: Date }[];
  plantoes: { turnos: number; cobertos: number; descobertos: { paciente: string; inicio: Date }[] };
  pendencias: { abertas: number; antigas: number };
  linhas: LinhaDoPaciente[];
  agenda: ItemDaAgenda[];
};

function contarPor<T>(lista: T[], chave: (x: T) => string): { nome: string; n: number }[] {
  const m = new Map<string, number>();
  for (const x of lista) m.set(chave(x), (m.get(chave(x)) ?? 0) + 1);
  return [...m.entries()].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome));
}

const NOME_DA_MEDICAO = new Map(MODELOS_DE_MEDICAO.map((m) => [m.tipo as string, m.nome]));

export function calcularIndicadores(lista: DadosDoPaciente[], periodo: Periodo, agora: Date, eu: string): Indicadores {
  const n = DIAS_DO_PERIODO[periodo];
  const dias = diasDoPeriodo(n, agora);
  const anteriores = diasDoPeriodo(n, agora, n);
  const diasDoGrafico = diasDoPeriodo(Math.max(7, n), agora);
  const hoje = chaveDoDia(agora);

  let adesao: Adesao = { previstas: 0, noHorario: 0 };
  let adesaoAnterior: Adesao = { previstas: 0, noHorario: 0 };
  const grafico = new Map<string, Adesao>(diasDoGrafico.map((d) => [d, { previstas: 0, noHorario: 0 }]));
  const naoDadas = { total: 0, recusas: 0, falta: 0, outros: 0 };
  const naoDadasPorPaciente: { nome: string; n: number }[] = [];
  const medicoesFora: { tipo: string; paciente: string }[] = [];
  let medicoesTotal = 0;
  const ocorrenciasNoPeriodo: { titulo: string }[] = [];
  let semAtendimento = 0;
  const estoqueMinimo: { titulo: string; paciente: string; dias: number | null }[] = [];
  const consultas: Indicadores['consultas'] = [];
  const plantoes: Indicadores['plantoes'] = { turnos: 0, cobertos: 0, descobertos: [] };
  const pendencias = { abertas: 0, antigas: 0 };
  const linhas: LinhaDoPaciente[] = [];
  const agenda: ItemDaAgenda[] = [];

  for (const d of lista) {
    const alertas: AlertaDoPaciente[] = [];
    const categoriaDe = new Map(d.plano.cuidados.map((c) => [c.registroId, c.categoria]));

    // 1 e 10. Doses no horário.
    const porDia = adesaoPorDia(d, [...new Set([...anteriores, ...diasDoGrafico, ...dias])].sort(), agora);
    const minha = dias.reduce((a, dia) => somar(a, porDia.get(dia) ?? { previstas: 0, noHorario: 0 }), { previstas: 0, noHorario: 0 });
    adesao = somar(adesao, minha);
    adesaoAnterior = anteriores.reduce((a, dia) => somar(a, porDia.get(dia) ?? { previstas: 0, noHorario: 0 }), adesaoAnterior);
    for (const dia of diasDoGrafico) grafico.set(dia, somar(grafico.get(dia)!, porDia.get(dia) ?? { previstas: 0, noHorario: 0 }));

    // 2. Doses (de medicamento) não dadas.
    const naoDadasDoPaciente = d.eventos.filter(
      (e) => e.tipo === 'dose_nao_administrada' && noPeriodo(e.ocorridoEm, dias) && (categoriaDe.get(txt(e.payload.cuidado_id)) ?? 'medicamento') === 'medicamento'
    );
    for (const e of naoDadasDoPaciente) {
      const motivo = txt(e.payload.motivo).toLowerCase();
      naoDadas.total++;
      if (motivo.startsWith('recus')) naoDadas.recusas++;
      else if (motivo.includes('falta')) naoDadas.falta++;
      else naoDadas.outros++;
    }
    if (naoDadasDoPaciente.length) {
      naoDadasPorPaciente.push({ nome: d.nome, n: naoDadasDoPaciente.length });
      alertas.push({ texto: naoDadasDoPaciente.length === 1 ? '1 dose não dada' : `${naoDadasDoPaciente.length} doses não dadas`, tom: 'atencao', peso: 2 });
    }

    // 3. Medições fora da referência.
    const medicoes = d.eventos.filter((e) => e.tipo === 'medicao_registrada' && noPeriodo(e.ocorridoEm, dias));
    medicoesTotal += medicoes.length;
    const fora = medicoes.filter((e) => ['abaixo', 'acima'].includes(txt(e.payload.situacao)) || ['abaixo', 'acima'].includes(txt(e.payload.situacao_diastolica)));
    for (const e of fora) medicoesFora.push({ tipo: NOME_DA_MEDICAO.get(txt(e.payload.tipo_medicao)) ?? (txt(e.payload.titulo) || 'Medição'), paciente: d.nome });
    for (const g of contarPor(fora, (e) => `${NOME_DA_MEDICAO.get(txt(e.payload.tipo_medicao)) ?? txt(e.payload.titulo)} ${txt(e.payload.situacao) === 'abaixo' ? 'baixa' : 'alta'}`)) {
      alertas.push({ texto: `${g.nome} ${g.n}x`, tom: 'perigo', peso: 3 });
    }

    // 4. Ocorrências.
    const regOc: RegistroDeOcorrencia[] = d.eventos.map((e) => ({ id: e.id, tipo: e.tipo, autorId: e.autorId, ocorridoEmUtc: e.ocorridoEm, payload: e.payload, pendenteDeSincronizar: false }));
    const ocorrencias = montarOcorrencias(regOc);
    for (const o of ocorrencias) if (noPeriodo(o.aconteceuEm || o.registradaEmUtc, dias)) ocorrenciasNoPeriodo.push({ titulo: o.titulo || 'Ocorrência' });
    const pendentes = ocorrencias.filter((o) => o.situacao === 'pendente');
    semAtendimento += pendentes.length;
    for (const o of pendentes) alertas.push({ texto: `${o.titulo || 'Ocorrência'} sem atendimento`, tom: 'perigo', peso: 5 });

    // 5. Estoque no mínimo (com a previsão de quando acaba, pelo consumo dos próximos 7 dias).
    for (const c of d.plano.cuidados) {
      const s = d.plano.estoque.get(c.registroId);
      if (!c.ativo || !s?.noMinimo) continue;
      const controle = lerControleDeEstoque(c.dados);
      const doses7 = diasDoPeriodo(7, agora, -6).reduce((t, dia) => t + gerarDosesDoDia(cuidadosParaAgenda({ ...d.plano, cuidados: [c] }), dia).filter((x) => !x.semHorario).length, 0);
      const fim = controle ? previsaoDoFim(s.restante, (doses7 * controle.consumoPorDose) / 7, agora) : null;
      estoqueMinimo.push({ titulo: c.titulo, paciente: d.nome, dias: fim ? fim.dias : null });
      alertas.push({ texto: `Estoque mínimo: ${c.titulo}`, tom: 'atencao', peso: 1 });
    }

    // 6. Consultas dos próximos 7 dias ainda não registradas.
    const registrosDoses = registrosDasDoses(d.eventos);
    const consultasDoPlano = cuidadosParaAgenda(d.plano, ['consulta']);
    for (const dia of diasDoPeriodo(7, agora, -6)) {
      for (const x of montarSituacaoDoDia(gerarDosesDoDia(consultasDoPlano, dia), registrosDoses, agora)) {
        if (!x.semHorario && x.instante.getTime() >= agora.getTime() && x.situacao === 'a_fazer') consultas.push({ contrato: d.paciente.contrato, titulo: x.titulo, paciente: d.nome, instante: x.instante });
      }
    }

    // 7. Turnos do plano com plantão aberto.
    const regPl: RegistroDePlantao[] = regOc;
    const plantoesDoPaciente = montarPlantoes(regPl);
    const turnos: TurnoBase[] = d.plano.turnos.map((t) => ({ ...t, id: t.registroId, rotulo: t.horaInicio }));
    let descobertos = 0;
    // Um turno só conta a partir do dia em que foi cadastrado (a primeira versão dele).
    const criadoEm = new Map(d.plano.turnos.map((t) => [t.registroId, (d.plano.historico.get(t.registroId) ?? []).reduce((m, v) => (v.em < m ? v.em : m), t.alteradoEm)]));
    const jaExistia = (x: { turno: TurnoBase; inicio: Date }) => !criadoEm.get(x.turno.id) || x.inicio.getTime() >= new Date(criadoEm.get(x.turno.id)!).getTime();
    for (const t of turnosEntre(turnos, dias[0], hoje).filter((x) => x.inicio.getTime() <= agora.getTime() && jaExistia(x))) {
      plantoes.turnos++;
      if (plantoesDoTurno(plantoesDoPaciente, t).length > 0) plantoes.cobertos++;
      else {
        descobertos++;
        plantoes.descobertos.push({ paciente: d.nome, inicio: t.inicio });
      }
    }
    if (descobertos) alertas.push({ texto: descobertos === 1 ? '1 turno sem plantão' : `${descobertos} turnos sem plantão`, tom: 'atencao', peso: 2 });

    // 8. Pendências abertas.
    const abertas = montarPendencias(regPl).filter((p) => p.situacao === 'pendente');
    pendencias.abertas += abertas.length;
    pendencias.antigas += abertas.filter((p) => agora.getTime() - new Date(p.criadaEm).getTime() > 24 * 3600_000).length;
    if (abertas.length) alertas.push({ texto: abertas.length === 1 ? '1 pendência aberta' : `${abertas.length} pendências abertas`, tom: 'atencao', peso: 1 });

    // 11. O resto do dia: atrasados e a fazer.
    const doDia: DoseDoDia[] = montarSituacaoDoDia(
      gerarDosesDoDia(cuidadosParaAgenda(d.plano).filter((c) => c.categoria !== 'controle_diario'), hoje).filter((x) => !x.semHorario),
      registrosDoses,
      agora
    );
    for (const x of doDia) {
      if (x.situacao === 'atrasada' || x.situacao === 'a_fazer') {
        agenda.push({ contrato: d.paciente.contrato, paciente: d.nome, titulo: x.titulo, categoria: x.categoria, instante: x.instante, atrasado: x.situacao === 'atrasada' });
      }
    }

    // 9. A linha do paciente.
    const ultimo = d.eventos.filter((e) => TIPOS_DE_CUIDADO.has(e.tipo)).reduce<string | null>((m, e) => (!m || e.ocorridoEm > m ? e.ocorridoEm : m), null);
    linhas.push({ contrato: d.paciente.contrato, pessoa: d.paciente.pessoa, nome: d.nome, adesao: porcentagem(minha), alertas: alertas.sort((a, b) => b.peso - a.peso), ultimoRegistro: ultimo });
  }

  const peso = (l: LinhaDoPaciente) => l.alertas.reduce((t, a) => t + a.peso, 0);
  linhas.sort((a, b) => peso(b) - peso(a) || (a.adesao ?? 101) - (b.adesao ?? 101) || a.nome.localeCompare(b.nome));
  agenda.sort((a, b) => Number(b.atrasado) - Number(a.atrasado) || a.instante.getTime() - b.instante.getTime());
  consultas.sort((a, b) => a.instante.getTime() - b.instante.getTime());
  estoqueMinimo.sort((a, b) => (a.dias ?? 999) - (b.dias ?? 999));
  plantoes.descobertos.sort((a, b) => b.inicio.getTime() - a.inicio.getTime());
  const maisDe = [...naoDadasPorPaciente].sort((a, b) => b.n - a.n)[0] ?? null;

  return {
    pacientes: lista.length,
    dias,
    adesao: { ...adesao, pct: porcentagem(adesao), anterior: porcentagem(adesaoAnterior) },
    adesaoPorDia: diasDoGrafico.map((dia) => ({ dia, ...grafico.get(dia)!, pct: porcentagem(grafico.get(dia)!) })),
    naoDadas: { ...naoDadas, maisDe },
    medicoes: { total: medicoesTotal, fora: medicoesFora.length, porTipo: contarPor(medicoesFora, (x) => x.tipo), pacientes: new Set(medicoesFora.map((x) => x.paciente)).size },
    ocorrencias: { total: ocorrenciasNoPeriodo.length, porTitulo: contarPor(ocorrenciasNoPeriodo, (x) => x.titulo), semAtendimento },
    estoque: { total: estoqueMinimo.length, primeiro: estoqueMinimo[0] ?? null },
    consultas,
    plantoes,
    pendencias,
    linhas,
    agenda,
  };
}
