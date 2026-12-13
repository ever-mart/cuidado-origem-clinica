/**
 * marca-da-clinica.ts — o padrão dos relatórios em PDF do painel Clínicas:
 *
 *   [logotipo da clínica]  Título do relatório
 *                          Nome da clínica
 *   ...
 *   rodapé: logotipo do Cuidado em Dia + "Gerado em ..." (como no app)
 *
 * Sem logotipo, vale o ícone do Cuidado em Dia. O navegador NÃO põe data,
 * título nem endereço da página: a página só tem margem embaixo, ocupada pela
 * linha "Gerado em ..." (meio) e "Pág. x de y" (direita; Chrome e Edge), e as demais margens
 * são feitas aqui dentro, em todas as páginas.
 *
 * Use cabecalhoDaClinica e paginasDaClinica, com CSS_DA_MARCA_DA_CLINICA no FIM
 * do <style> (depois de CSS_DA_MARCA).
 */
import { iconeDoCabecalho, paginasComRodape } from '@/marca/relatorios';
import { escaparHtml as e } from '@/regras/chat/pdf';
import { t } from '@/textos';
import type { LogoDaClinica } from '@/servidor/marca-clinica';

export const CSS_DA_MARCA_DA_CLINICA = `
  @page {
    margin: 0 0 7mm 0;
    @bottom-center { font: 10px Arial, Helvetica, sans-serif; color: #56657A; }
    @bottom-right { content: "Pág. " counter(page) " de " counter(pages); font: 10px Arial, Helvetica, sans-serif; color: #56657A; margin-right: 14mm; }
  }
  body { padding: 0 14mm; }
  .folha-topo { height: 14mm; }
  table.folha > thead > tr > td { border: 0; padding: 0; }
  .folha-espaco { height: 46px; }
  .rodape-marca { left: 14mm; right: 14mm; bottom: 0; height: 34px; font-size: 0; }
  .rodape-marca img { margin: 0 auto; }
  .cab-clinica { display: flex; align-items: center; gap: 12px; margin: 0 0 8px; }
  .cab-clinica .cab-logo { max-height: 56px; max-width: 140px; width: auto; height: auto; object-fit: contain; flex: none; }
  .cab-clinica .cab-logo.padrao { width: 40px; height: 40px; }
  .cab-clinica h1 { margin: 0; }
  .cab-clinica .cab-pessoa { margin: 2px 0 0; }
`;

/** Logotipo da clínica à esquerda; ao lado, o título e, abaixo, o nome da clínica. */
export function cabecalhoDaClinica(tituloHtml: string, nomeDaClinica: string, logo: LogoDaClinica): string {
  const imagem = logo ? `<img class="cab-logo" src="${logo}" alt="">` : `<img class="cab-logo padrao" src="${iconeDoCabecalho()}" alt="">`;
  return `<div class="cab-clinica">${imagem}<div><h1>${tituloHtml}</h1><p class="cab-pessoa">${e(nomeDaClinica)}</p></div></div>`;
}

/** Texto dentro de uma string do CSS ("..."). */
const textoCss = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n<>]/g, ' ');

/**
 * Conteúdo do <body>: o rodapé do app (logotipo do Cuidado em Dia) e a margem
 * do alto repetida em cada página. Embaixo do logotipo, numa só linha:
 * "Gerado em ... pelo Cuidado em Dia" no meio e "Pág. x de y" à direita
 * (os dois na margem de baixo da página, para ficarem alinhados).
 */
export function paginasDaClinica(conteudoHtml: string, geradoEm: string): string {
  const linha = `<style>@page { @bottom-center { content: "${textoCss(t.relatorioMarca.geradoEm(geradoEm))}"; } }</style>`;
  return (
    linha +
    paginasComRodape(conteudoHtml, geradoEm).replace(
      '<table class="folha">',
      '<table class="folha"><thead><tr><td><div class="folha-topo"></div></td></tr></thead>'
    )
  );
}
