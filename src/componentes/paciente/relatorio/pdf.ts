/**
 * pdf.ts — o Relatório do paciente em PDF: monta a página (com a marca dos
 * relatórios do app) e abre a janela de impressão do navegador, onde se escolhe
 * "Salvar como PDF". Nada fica gravado no navegador.
 *
 * As seções de medicamentos e ocorrências são as do "Resumo para a consulta"
 * do app (listaDeSecoesDaConsulta); as demais seguem o mesmo estilo.
 */
import { cabecalhoDaClinica, CSS_DA_MARCA_DA_CLINICA, paginasDaClinica } from '@/componentes/relatorios/marca-da-clinica';
import { CSS_DA_MARCA, nomeEIdade } from '@/marca/relatorios';
import { dataHora, escaparHtml as e } from '@/regras/chat/pdf';
import { CSS_DA_CONSULTA, listaDeSecoesDaConsulta, textoDaFaixa, textoDaMedicao, resumoDaSerie } from '@/regras/relatorios/consulta';
import type { LogoDaClinica } from '@/servidor/marca-clinica';
import type { Relatorio } from '@/servidor/relatorio-paciente';

import { svgDoRelatorio, numeroBR } from './grafico';
import { cartoesDoRelatorio, desvioTexto, diaHora, LEGENDA_DO_GRAFICO, textoDoPeriodo } from './textos';

const CSS = `
  .cartoes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0 4px; }
  .cartao { border: 1px solid #D3DCE6; border-radius: 6px; padding: 6px 8px; page-break-inside: avoid; }
  .cartao .rot { color: #56657A; font-size: 10px; }
  .cartao .val { font-size: 17px; font-weight: bold; color: #0B1B33; }
  .cartao .det { color: #56657A; font-size: 10px; }
  .cartao.perigo .val { color: #C62828; } .cartao.atencao .val { color: #B26A00; } .cartao.sucesso .val { color: #2E7D32; }
  .paciente { font-size: 13px; margin: 6px 0 2px; }
  .obs { border-left: 3px solid #D3DCE6; padding: 2px 8px; margin: 6px 0; page-break-inside: avoid; }
`;

export function htmlDoRelatorio(r: Relatorio, pessoa: { nome: string; idade: number | null }, geradoEm: Date, clinica: { nome: string; logo: LogoDaClinica }): string {
  const [medicamentos, ocorrencias] = listaDeSecoesDaConsulta({
    pessoa: pessoa.nome,
    idade: pessoa.idade,
    medico: null,
    periodo: r.periodo,
    medicamentos: r.medicamentos,
    ocorrencias: r.ocorrencias.lista,
    medicoes: [],
  });

  const cartoes = cartoesDoRelatorio(r)
    .map((c) => `<div class="cartao ${c.tom ?? ''}"><div class="rot">${e(c.rotulo)}</div><div class="val">${e(c.valor)}</div><div class="det">${e(c.detalhe)}</div></div>`)
    .join('');

  const resumo = r.medicoes.resumo.length
    ? `<table><thead><tr><th>Medição</th><th>Mínimo</th><th>Máximo</th><th>Média</th><th>Fora da faixa</th><th>Maior desvio</th></tr></thead><tbody>${r.medicoes.resumo
        .map(
          (l) =>
            `<tr><td>${e(l.titulo)}${l.unidade ? ` <span class="sus">(${e(l.unidade)})</span>` : ''}</td><td class="num">${numeroBR(l.minimo)}</td><td class="num">${numeroBR(l.maximo)}</td><td class="num">${numeroBR(l.media)}</td><td class="num${l.fora ? ' fora' : ''}">${l.fora} de ${l.n}</td><td>${e(desvioTexto(l))}</td></tr>`
        )
        .join('')}</tbody></table>`
    : '<p class="sus">Nenhuma medição registrada no período.</p>';

  const graficos = r.medicoes.series
    .map((s) => `<div class="graf"><h3>${e(s.titulo)}${s.unidade ? ` (${e(s.unidade)})` : ''}</h3><p class="sus">${e(resumoDaSerie(s))}</p>${svgDoRelatorio(s)}</div>`)
    .join('');

  const fora = r.medicoes.foraDaFaixa.length
    ? `<table><thead><tr><th>Quando</th><th>Medição</th><th>Valor</th><th>Faixa</th><th>Situação</th><th>Quem mediu</th></tr></thead><tbody>${r.medicoes.foraDaFaixa
        .map((m) => {
          const acima = m.indicador === 'acima' || m.indicadorDiastolica === 'acima';
          return `<tr><td>${e(dataHora(m.quando))}</td><td>${e(m.titulo)}</td><td class="fora">${e(textoDaMedicao(m))}</td><td>${e(textoDaFaixa(m))}</td><td class="fora">${acima ? '▲ acima' : '▼ abaixo'}</td><td>${e(m.autor)}</td></tr>`;
        })
        .join('')}</tbody></table>`
    : '<p class="sus">Nenhuma medição fora da faixa no período.</p>';

  const plantoes = r.plantoes.length
    ? r.plantoes
        .map(
          (p) =>
            `<div class="obs"><b>${e(diaHora(p.quando))} · ${e(p.autor)}</b>${p.observacoes ? `<div><span class="sus">Observações:</span> ${e(p.observacoes)}</div>` : ''}${p.recomendacoes ? `<div><span class="sus">Recomendações:</span> ${e(p.recomendacoes)}</div>` : ''}</div>`
        )
        .join('')
    : '<p class="sus">Nenhuma observação de plantão no período.</p>';

  const secoes = [
    { titulo: 'Indicadores de cuidado', corpo: `<div class="cartoes">${cartoes}</div>` },
    { titulo: 'Resumo das medições', corpo: resumo },
    { titulo: 'Gráficos das medições', corpo: graficos ? `<p class="legenda">${e(LEGENDA_DO_GRAFICO)}</p>${graficos}` : '<p class="sus">Nenhuma medição registrada no período.</p>' },
    { titulo: `Medições fora da faixa (${r.medicoes.foraDaFaixa.length})`, corpo: fora },
    medicamentos,
    ocorrencias,
    { titulo: `Observações dos plantões (${r.plantoes.length})`, corpo: plantoes },
  ];

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>Relatório do paciente · ${e(pessoa.nome)}</title>
<style>${CSS_DA_CONSULTA}${CSS_DA_MARCA}${CSS_DA_MARCA_DA_CLINICA}${CSS}</style></head><body>
${paginasDaClinica(
  `${cabecalhoDaClinica('Relatório de cuidados', clinica.nome, clinica.logo)}
<p class="paciente"><span class="sus">Paciente:</span> <b>${e(nomeEIdade(pessoa))}</b></p>
<p class="sub">${e(textoDoPeriodo(r))}</p>
${secoes.map((s, i) => `<h2>${i + 1}. ${e(s.titulo)}</h2>\n${s.corpo}`).join('\n')}`,
  dataHora(geradoEm)
)}
</body></html>`;
}

/** Abre a impressão do navegador com o relatório (num quadro escondido, sem abrir outra aba). */
export function imprimirRelatorio(html: string): void {
  if (typeof document === 'undefined') return;
  const quadro = document.createElement('iframe');
  quadro.setAttribute('aria-hidden', 'true');
  quadro.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  quadro.onload = () => {
    const janela = quadro.contentWindow;
    if (!janela) return;
    janela.focus();
    janela.print();
    // O quadro sai depois (alguns navegadores imprimem de forma assíncrona).
    setTimeout(() => quadro.remove(), 60_000);
  };
  quadro.srcdoc = html;
  document.body.appendChild(quadro);
}
