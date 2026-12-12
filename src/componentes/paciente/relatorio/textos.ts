/**
 * textos.ts — os números e textos do Relatório do paciente, iguais na tela e no PDF.
 */
import type { Tom } from '@/tema/tokens';
import type { NomeDoIcone } from '@/componentes/ui/icone';
import { diaParaTexto } from '@/regras/relatorios/ocorrencias';
import type { LinhaDoResumo, Relatorio } from '@/servidor/relatorio-paciente';

import { numeroBR } from './grafico';

export type CartaoDoRelatorio = { rotulo: string; valor: string; detalhe: string; tom?: Tom; icone: NomeDoIcone };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const p2 = (n: number) => String(n).padStart(2, '0');
export const diaHora = (iso: string) => {
  const d = new Date(iso);
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
export const diaCurto = (iso: string) => diaHora(iso).slice(0, 5);
export const textoDoPeriodo = (r: Pick<Relatorio, 'periodo'>) => `${diaParaTexto(r.periodo.de)} a ${diaParaTexto(r.periodo.ate)}`;

export function cartoesDoRelatorio(r: Relatorio): CartaoDoRelatorio[] {
  const a = r.adesao;
  const dif = a.pct !== null && a.anterior !== null ? a.pct - a.anterior : null;
  const comparacao = dif === null ? '' : dif === 0 ? 'igual ao período anterior · ' : `${dif > 0 ? '↑' : '↓'} ${Math.abs(dif)} pts vs. período anterior · `;
  const n = r.naoDadas;
  const motivos = [n.recusas ? plural(n.recusas, 'recusa', 'recusas') : '', n.falta ? `${n.falta} em falta` : '', n.outros ? plural(n.outros, 'outro motivo', 'outros motivos') : '']
    .filter(Boolean)
    .join(' · ');
  const oc = r.ocorrencias;
  const t = r.turnos;
  const pe = r.pendencias;
  const diasDaPendencia = pe.maisAntiga ? Math.floor((Date.now() - new Date(pe.maisAntiga).getTime()) / 86_400_000) : 0;
  return [
    {
      rotulo: 'Medicamentos no horário',
      valor: a.pct === null ? '—' : `${a.pct}%`,
      detalhe: a.previstas ? `${comparacao}${a.noHorario} de ${a.previstas} doses (±30 min)` : 'Nenhuma dose prevista no período',
      tom: a.pct === null ? undefined : a.pct >= 95 ? 'sucesso' : a.pct >= 85 ? 'atencao' : 'perigo',
      icone: 'remedio',
    },
    { rotulo: 'Doses não dadas', valor: String(n.total), detalhe: motivos || 'Nenhuma no período', tom: n.total ? 'atencao' : undefined, icone: 'alerta' },
    {
      rotulo: 'Cuidados realizados',
      valor: String(r.cuidados.realizados),
      detalhe: [`atividades, procedimentos e consultas`, r.cuidados.controles ? plural(r.cuidados.controles, 'controle diário', 'controles diários') : '', r.cuidados.naoFeitos ? `${r.cuidados.naoFeitos} não feitos` : '']
        .filter(Boolean)
        .join(' · '),
      icone: 'ok',
    },
    {
      rotulo: 'Medições fora da faixa',
      valor: r.medicoes.total ? `${r.medicoes.fora} de ${r.medicoes.total}` : '—',
      detalhe: r.medicoes.total ? 'fora da faixa de referência do plano' : 'Nenhuma medição no período',
      tom: r.medicoes.fora ? 'perigo' : undefined,
      icone: 'paciente',
    },
    {
      rotulo: 'Ocorrências',
      valor: String(oc.lista.length),
      detalhe: oc.semAtendimento ? `${oc.semAtendimento} sem atendimento` : oc.lista.length ? 'todas atendidas' : 'Nenhuma no período',
      tom: oc.semAtendimento ? 'perigo' : undefined,
      icone: 'sino',
    },
    {
      rotulo: 'Turnos cobertos',
      valor: t.previstos ? `${t.cobertos} de ${t.previstos}` : '—',
      detalhe: t.previstos ? (t.previstos - t.cobertos ? `${t.previstos - t.cobertos} sem plantão aberto` : 'todos com plantão') : 'Nenhum turno no plano',
      tom: t.previstos - t.cobertos ? 'atencao' : undefined,
      icone: 'relogio',
    },
    {
      rotulo: 'Pendências abertas',
      valor: String(pe.abertas),
      detalhe: pe.abertas ? (diasDaPendencia ? `a mais antiga há ${plural(diasDaPendencia, 'dia', 'dias')}` : 'a mais antiga é de hoje') : 'Nenhuma agora',
      tom: pe.abertas ? 'atencao' : undefined,
      icone: 'arquivo',
    },
  ];
}

export function desvioTexto(l: LinhaDoResumo): string {
  if (!l.maiorDesvio) return '—';
  const d = l.maiorDesvio;
  return `${numeroBR(d.valor)} em ${diaCurto(d.quando)} (${d.diferenca > 0 ? '+' : '−'}${numeroBR(Math.abs(d.diferenca))})`;
}

export const LEGENDA_DO_GRAFICO = 'Faixa verde: referência do plano de cuidados. ▲ acima e ▼ abaixo da faixa (em vermelho, com o valor). Na pressão, azul é a sistólica e roxo a diastólica.';
