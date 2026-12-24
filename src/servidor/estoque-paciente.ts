/**
 * estoque-paciente.ts — Estoque de Medicamentos do paciente no painel: a mesma conta
 * e as mesmas cores do Relatório de Controle de Estoque do app (regras do app).
 *
 * O estoque vem do plano (planoDoPaciente: última contagem − doses dadas depois dela,
 * mínimo das Configurações do app). Só entram os medicamentos ativos com
 * "Controlar estoque" ligado. Quem não vê registros (o administrativo, D3) não vê o estoque.
 *
 * `estoqueBaixo` guarda o resultado por alguns minutos, para a lista de Pacientes e a
 * página do paciente não pedirem a mesma coisa várias vezes. O banco soma as doses
 * (clinica_estoque_resumo, migração 20270220120000 do Cuidado em Dia) e devolve só os
 * totais; quem decide se está no mínimo são as mesmas regras do app, aqui.
 */
import { chaveDoDia, somarDias } from '@/regras/agenda/dia';
import { horariosNoDia, lerRecorrencia } from '@/regras/agenda/recorrencia';
import { lerFotografiaCuidado } from '@/regras/cadastros/fotografia';
import { ESTOQUE_MINIMO_PADRAO, lerControleDeEstoque, situacaoDoEstoque } from '@/regras/cuidados/estoque';
import { montarGraficoDeEstoque, type BarraDoGrafico, type CorDaBarra, type GrupoDoEstoque } from '@/regras/relatorios/estoque';
import { chamar } from '@/servidor/cliente';
import { planoDoPaciente } from '@/servidor/paciente-clinico';

export type EstoqueDoPaciente = {
  minimo: number;
  barras: BarraDoGrafico[];
  grupos: GrupoDoEstoque[];
  maximo: number;
  contagem: Record<CorDaBarra, number>;
};

/** Média de doses por dia nos próximos 14 dias (0 = sem horário fixo), como no app. */
function dosesPorDia(dados: Record<string, unknown>, agora: Date): number {
  const r = lerRecorrencia(dados);
  if (!r) return 0;
  const hoje = chaveDoDia(agora);
  let total = 0;
  for (let i = 0; i < 14; i++) total += horariosNoDia(r, somarDias(hoje, i)).length;
  return Math.round((total / 14) * 100) / 100;
}

export async function estoqueDoPaciente(contrato: string): Promise<EstoqueDoPaciente> {
  const plano = await planoDoPaciente(contrato);
  const agora = new Date();
  const medicamentos = plano.cuidados
    .filter((c) => c.categoria === 'medicamento' && c.ativo && plano.estoque.has(c.registroId))
    .map((c) => {
      const controle = lerControleDeEstoque(c.dados);
      return {
        cuidadoId: c.registroId,
        titulo: c.titulo,
        situacao: plano.estoque.get(c.registroId)!,
        consumo: controle ? { quantidadeDose: controle.consumoPorDose, dosesPorDia: dosesPorDia(c.dados, agora) } : undefined,
      };
    });
  const r = { minimo: plano.estoqueMinimo, ...montarGraficoDeEstoque(medicamentos, plano.estoqueMinimo, agora) };
  guardar(contrato, r.contagem.vermelha);
  return r;
}

// ---------------------------------------------------------------- indicador (lista e aba)

const VALIDADE_MS = 5 * 60 * 1000;
const lembrados = new Map<string, { em: number; abaixo: number }>();
const pedidos = new Map<string, Promise<number>>();

function guardar(contrato: string, abaixo: number) {
  lembrados.set(contrato, { em: Date.now(), abaixo });
}

type ResumoDoEstoque = { contrato: string; minimo: number | null; medicamentos: { payload: unknown; total: number; sem_quantidade: number }[] };

/** A conta da lista a partir dos totais do banco; null = cadastro que as regras não leem (faz a conta completa). */
function contarNoMinimo(r: ResumoDoEstoque): number | null {
  const minimo = r.minimo ?? ESTOQUE_MINIMO_PADRAO;
  const medicamentos = [];
  for (const m of r.medicamentos) {
    const f = lerFotografiaCuidado(m.payload);
    if (!f) return null;
    const controle = lerControleDeEstoque(f.cuidado.dados);
    if (!controle || !f.cuidado.ativo) continue;
    const consumido = m.total + m.sem_quantidade * controle.consumoPorDose;
    medicamentos.push({ cuidadoId: f.registroId, titulo: f.cuidado.titulo, situacao: situacaoDoEstoque(controle, consumido, minimo) });
  }
  return montarGraficoDeEstoque(medicamentos, minimo).contagem.vermelha;
}

/** Quantos estão no mínimo em cada contrato, numa consulta só. Falta no mapa = faça a conta completa. */
async function contarNoBanco(contratos: string[]): Promise<Map<string, number>> {
  let lista: ResumoDoEstoque[] | null;
  try {
    lista = await chamar<ResumoDoEstoque[] | null>('clinica_estoque_resumo', { p_contratos: contratos });
  } catch (e) {
    // Servidor ainda sem a função: conta completa, como antes.
    if (e instanceof Error && /clinica_estoque_resumo/.test(e.message)) return new Map();
    throw e;
  }
  const r = new Map<string, number>();
  for (const x of lista ?? []) {
    const n = contarNoMinimo(x);
    if (n === null) continue;
    r.set(x.contrato, n);
    guardar(x.contrato, n);
  }
  return r;
}

const contaCompleta = (contrato: string) =>
  estoqueDoPaciente(contrato)
    .then((r) => r.contagem.vermelha)
    .catch(() => 0);

/** Quantos medicamentos estão no estoque mínimo ou abaixo (0 = nenhum; erro conta como 0). */
export function estoqueBaixo(contrato: string): Promise<number> {
  const l = lembrados.get(contrato);
  if (l && Date.now() - l.em < VALIDADE_MS) return Promise.resolve(l.abaixo);
  const andando = pedidos.get(contrato);
  if (andando) return andando;
  const p = contarNoBanco([contrato])
    .then((r) => r.get(contrato) ?? contaCompleta(contrato))
    .catch(() => 0)
    .finally(() => pedidos.delete(contrato));
  pedidos.set(contrato, p);
  return p;
}

/** Vários pacientes de uma vez (a lista de Pacientes). */
export async function estoqueBaixoDeVarios(contratos: string[], aoSaber: (contrato: string, abaixo: number) => void, simultaneos = 3) {
  const fila: string[] = [];
  for (const c of contratos) {
    const l = lembrados.get(c);
    if (l && Date.now() - l.em < VALIDADE_MS) aoSaber(c, l.abaixo);
    else fila.push(c);
  }
  if (!fila.length) return;
  let faltam = fila;
  try {
    const r = await contarNoBanco(fila);
    for (const [c, n] of r) aoSaber(c, n);
    faltam = fila.filter((c) => !r.has(c));
  } catch {
    for (const c of fila) aoSaber(c, 0);
    return;
  }
  // Só o que o banco não respondeu, poucos de cada vez.
  const trabalhar = async () => {
    for (let c = faltam.shift(); c; c = faltam.shift()) aoSaber(c, await contaCompleta(c));
  };
  await Promise.all(Array.from({ length: Math.min(simultaneos, faltam.length) }, trabalhar));
}
