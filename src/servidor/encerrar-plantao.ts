/**
 * encerrar-plantao.ts — os plantões que o cuidador não encerrou e o
 * fechamento pelo painel (pedido do Everson em 25/12/2026; migração
 * 20270303120000_clinicas_encerrar_plantao_esquecido.sql do Cuidado em Dia).
 *
 * Quem encerra é o banco que decide: o responsável técnico ou o profissional
 * da equipe do paciente. O resumo do turno usa as MESMAS regras do app
 * (regras/plantao/relatorio, do submódulo), com os registros do paciente.
 */
import { gerarDosesDoDia, montarSituacaoDoDia, somarDias } from '@/regras/agenda/dia';
import { montarOcorrencias } from '@/regras/cuidados/ocorrencias';
import { dentroDoTurno, type TurnoNoDia } from '@/regras/plantao/janela';
import { montarPendencias } from '@/regras/plantao/pendencias';
import { montarPlantoes, plantoesDoTurno, turnoDoPlantao, type Plantao } from '@/regras/plantao/plantoes';
import { montarRelatorio, type Relatorio } from '@/regras/plantao/relatorio';
import { lerTelefone, type Telefone } from '@/componentes/ui/telefone';
import { chamar } from '@/servidor/cliente';
import { cuidadosParaAgenda, eventosDesde, registrosDasDoses } from '@/servidor/indicadores-profissional';
import { planoDoPaciente, registrosDoPaciente, type Registro } from '@/servidor/paciente-clinico';

const txt = (v: unknown) => (typeof v === 'string' ? v : '');

export type PlantaoAberto = {
  /** contrato|plantão, igual à chave de "De plantão agora". */
  chave: string;
  id: string;
  contrato: string;
  paciente: string;
  cuidador: { id: string; nome: string; telefone: Telefone | null };
  previstoInicio: Date;
  previstoFim: Date;
  entrada: Date;
  podeEncerrar: boolean;
};

/** Os plantões abertos da clínica (o Início mostra os que já passaram do fim). */
export async function lerPlantoesAbertos(org: string): Promise<PlantaoAberto[]> {
  const lista = await chamar<unknown>('clinica_plantoes_nao_encerrados', { p_org: org });
  return (Array.isArray(lista) ? (lista as Record<string, unknown>[]) : []).map((o) => ({
    chave: `${txt(o.contrato)}|${txt(o.plantao_id)}`,
    id: txt(o.plantao_id),
    contrato: txt(o.contrato),
    paciente: txt(o.paciente) || '(sem nome)',
    cuidador: { id: txt(o.cuidador_id), nome: txt(o.cuidador) || '(sem nome)', telefone: lerTelefone(o.telefone) },
    previstoInicio: new Date(txt(o.previsto_inicio)),
    previstoFim: new Date(txt(o.previsto_fim)),
    entrada: new Date(txt(o.entrada)),
    podeEncerrar: o.pode_encerrar === true,
  }));
}

export type NovaPendencia = { titulo: string; descricao: string };

export async function encerrarPlantao(
  p: PlantaoAberto,
  e: { fim: Date; motivo: string; recomendacoes: string; observacoes: string; pendencias: NovaPendencia[] }
): Promise<void> {
  await chamar('clinica_encerrar_plantao', {
    p_contrato: p.contrato,
    p_plantao: p.id,
    p_fim: e.fim.toISOString(),
    p_motivo: e.motivo,
    p_recomendacoes: e.recomendacoes,
    p_observacoes: e.observacoes,
    p_pendencias: e.pendencias,
  });
}

export type ResumoDoTurno = { turno: TurnoNoDia; plantao: Plantao; relatorio: Relatorio };

/** O resumo do turno (o mesmo do fechamento no app). null = o plantão não veio nos registros. */
export async function resumoDoTurno(p: PlantaoAberto): Promise<ResumoDoTurno | null> {
  const agora = new Date();
  // Um dia antes do turno: o plantão pode ter sido aberto antes da hora.
  const desde = new Date(Math.min(p.entrada.getTime(), p.previstoInicio.getTime()) - 86_400_000);
  const [plano, doPeriodo, semData] = await Promise.all([
    planoDoPaciente(p.contrato),
    eventosDesde(p.contrato, desde),
    // Ocorrências e pendências antigas podem continuar em aberto.
    registrosDoPaciente(p.contrato, { tipos: ['ocorrencia_registrada', 'ocorrencia_atendida', 'pendencia_criada', 'pendencia_resolvida', 'correcao'] }),
  ]);
  const todos = new Map<string, Registro>([...semData, ...doPeriodo].map((r) => [r.id, r]));
  // Vale a versão mais nova: um registro editado ou corrigido por outro sai.
  const substituidos = new Set([...todos.values()].map((r) => r.referencia).filter(Boolean));
  const validos = [...todos.values()].filter((r) => !substituidos.has(r.id) && r.tipo !== 'correcao');
  const regs = validos.map((r) => ({ id: r.id, tipo: r.tipo, autorId: r.autorId, ocorridoEmUtc: r.ocorridoEm, payload: r.payload, pendenteDeSincronizar: false }));

  const plantoes = montarPlantoes(regs);
  const plantao = plantoes.find((x) => x.id === p.id);
  if (!plantao) return null;
  const turno = turnoDoPlantao(plantao);

  // A agenda do turno, igual à do app: um turno cabe no dia do início e no seguinte.
  const cuidados = cuidadosParaAgenda(plano);
  const previstas = [turno.dia, somarDias(turno.dia, 1)].flatMap((dia) => gerarDosesDoDia(cuidados, dia));
  const doses = montarSituacaoDoDia(previstas, registrosDasDoses(validos), agora).filter((d) =>
    d.semHorario ? d.marca.startsWith(turno.dia) : dentroDoTurno(turno, d.instante)
  );
  const relatorio = montarRelatorio({ turno, plantoes: plantoesDoTurno(plantoes, turno), doses, ocorrencias: montarOcorrencias(regs), pendencias: montarPendencias(regs) });
  return { turno, plantao, relatorio };
}
