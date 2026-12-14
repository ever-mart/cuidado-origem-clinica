/**
 * estoque-paciente.ts — Estoque de Medicamentos do paciente no painel: a mesma conta
 * e as mesmas cores do Relatório de Controle de Estoque do app (regras do app).
 *
 * O estoque vem do plano (planoDoPaciente: última contagem − doses dadas depois dela,
 * mínimo das Configurações do app). Só entram os medicamentos ativos com
 * "Controlar estoque" ligado. Quem não vê registros (o administrativo, D3) não vê o estoque.
 *
 * `estoqueBaixo` guarda o resultado por alguns minutos, para a lista de Pacientes e a
 * página do paciente não pedirem a mesma coisa várias vezes.
 */
import { chaveDoDia, somarDias } from '@/regras/agenda/dia';
import { horariosNoDia, lerRecorrencia } from '@/regras/agenda/recorrencia';
import { lerControleDeEstoque } from '@/regras/cuidados/estoque';
import { montarGraficoDeEstoque, type BarraDoGrafico, type CorDaBarra, type GrupoDoEstoque } from '@/regras/relatorios/estoque';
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

/** Quantos medicamentos estão no estoque mínimo ou abaixo (0 = nenhum; erro conta como 0). */
export function estoqueBaixo(contrato: string, renovar = false): Promise<number> {
  const l = lembrados.get(contrato);
  if (!renovar && l && Date.now() - l.em < VALIDADE_MS) return Promise.resolve(l.abaixo);
  const andando = pedidos.get(contrato);
  if (andando) return andando;
  const p = estoqueDoPaciente(contrato)
    .then((r) => r.contagem.vermelha)
    .catch(() => 0)
    .finally(() => pedidos.delete(contrato));
  pedidos.set(contrato, p);
  return p;
}

/** Vários pacientes, poucos de cada vez (a lista de Pacientes). */
export async function estoqueBaixoDeVarios(contratos: string[], aoSaber: (contrato: string, abaixo: number) => void, simultaneos = 3) {
  const fila = [...contratos];
  const trabalhar = async () => {
    for (let c = fila.shift(); c; c = fila.shift()) aoSaber(c, await estoqueBaixo(c));
  };
  await Promise.all(Array.from({ length: Math.min(simultaneos, fila.length) }, trabalhar));
}
