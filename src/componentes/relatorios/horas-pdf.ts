/**
 * horas-pdf.ts — o Relatório de horas em PDF (impressão do navegador → "Salvar como PDF").
 * Um resumo por cuidador e, em seguida, os plantões de cada um.
 */
import { cabecalhoDaClinica, CSS_DA_MARCA_DA_CLINICA } from '@/componentes/relatorios/marca-da-clinica';
import { CSS_DA_MARCA, paginasComRodape } from '@/marca/relatorios';
import { dataHora, escaparHtml as e } from '@/regras/chat/pdf';
import { CSS_DA_CONSULTA } from '@/regras/relatorios/consulta';
import type { MarcaDaClinica } from '@/servidor/marca-clinica';
import { diaTexto, hora, horasTexto, NOME_DA_SITUACAO, resumoPorCuidador, semFim, type PlantaoCalculado } from '@/servidor/horas';

export function htmlDasHoras(clinica: string, periodo: { de: string; ate: string }, lista: PlantaoCalculado[], geradoEm: Date, marca: MarcaDaClinica): string {
  const resumo = resumoPorCuidador(lista);
  const linhaResumo = resumo
    .map(
      (r) =>
        `<tr><td><b>${e(r.cuidador)}</b> <span class="sus">${r.vinculo ? r.vinculo.toUpperCase() : ''}</span></td><td class="num">${horasTexto(r.previstos)}</td><td class="num">${horasTexto(r.normais)}</td><td class="num">${r.extras ? horasTexto(r.extras) : '—'}</td><td class="num"><b>${horasTexto(r.total)}</b></td><td class="num">${r.plantoes}</td><td class="num">${r.atrasos}</td><td class="num">${r.semFim}</td></tr>`
    )
    .join('');
  const detalhes = resumo
    .map((r) => {
      const dele = lista.filter((p) => p.cuidadorId === r.cuidadorId);
      return `<h3 style="margin-top:14px">${e(r.cuidador)} · ${r.plantoes} ${r.plantoes === 1 ? 'plantão' : 'plantões'} · ${horasTexto(r.total)}</h3>
<table><thead><tr><th>Dia</th><th>Paciente</th><th>Turno</th><th>Entrada</th><th>Saída</th><th>Normais</th><th>Extras</th><th>Total</th><th>Obs.</th></tr></thead><tbody>${dele
        .map(
          (p) =>
            `<tr><td>${diaTexto(p.dia)}</td><td>${e(p.paciente)}</td><td>${hora(p.previstoInicio)}–${hora(p.previstoFim)}</td><td${p.atrasou ? ' class="fora"' : ''}>${hora(p.entrada)}</td><td>${p.saida ? hora(p.saida) : '—'}</td><td class="num">${horasTexto(p.total - p.extras)}</td><td class="num">${p.extras ? horasTexto(p.extras) : '—'}</td><td class="num"><b>${horasTexto(p.total)}</b></td><td class="sus">${[p.atrasou ? `atraso ${p.atraso} min` : '', p.saidaAntecipada ? `saiu ${p.saidaAntecipada} min antes` : '', semFim(p) ? NOME_DA_SITUACAO[p.situacao] : ''].filter(Boolean).join(' · ')}</td></tr>`
        )
        .join('')}</tbody></table>`;
    })
    .join('');
  const total = lista.reduce((t, p) => t + p.total, 0);
  const extras = lista.reduce((t, p) => t + p.extras, 0);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Horas trabalhadas · ${e(clinica)}</title>
<style>${CSS_DA_CONSULTA}${CSS_DA_MARCA}${CSS_DA_MARCA_DA_CLINICA}</style></head><body>
${paginasComRodape(
  `${cabecalhoDaClinica('Horas trabalhadas dos cuidadores', { nome: clinica, idade: null }, marca)}
<p class="sub">${diaTexto(periodo.de)} a ${diaTexto(periodo.ate)} · ${lista.length} plantões · ${horasTexto(total)} no total, ${horasTexto(extras)} de horas extras</p>
<p class="sus">Horas extras: entrada antes do início ou saída depois do fim do turno; somam no total. Variações de até 5 min por marcação (10 min no dia) não contam. Atraso: entrada mais de 15 min depois do início. Sem fim informado: conta as horas previstas.</p>
<h2>1. Resumo por cuidador</h2>
<table><thead><tr><th>Cuidador</th><th>Previstas</th><th>Normais</th><th>Extras</th><th>Total</th><th>Plantões</th><th>Atrasos</th><th>Sem fim</th></tr></thead><tbody>${linhaResumo}</tbody></table>
<h2>2. Plantões de cada cuidador</h2>
${detalhes}`,
  dataHora(geradoEm)
)}
</body></html>`;
}
