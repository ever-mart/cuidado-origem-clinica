/**
 * marca-da-clinica.ts — cabeçalho dos relatórios em PDF do painel com a marca
 * da clínica (configurada em Configurações, por RT ou ADM):
 *
 *   [logotipo da clínica]  Título do relatório            [imagem com o nome]
 *                          Nome (e idade) da pessoa
 *
 * Sem logotipo, vale o ícone do Cuidado em Dia (o padrão dos relatórios do
 * app). Sem a imagem com o nome, o lado direito fica vazio. O rodapé não muda:
 * continua o logotipo do Cuidado em Dia (paginasComRodape, do app).
 *
 * Use no lugar de cabecalhoComMarca, com CSS_DA_MARCA_DA_CLINICA no FIM do <style>
 * (depois de CSS_DA_MARCA).
 */
import { iconeDoCabecalho, nomeEIdade, type PessoaDoRelatorio } from '@/marca/relatorios';
import { escaparHtml as e } from '@/regras/chat/pdf';
import type { MarcaDaClinica } from '@/servidor/marca-clinica';

export const CSS_DA_MARCA_DA_CLINICA = `
  .cab-clinica { display: flex; align-items: center; gap: 12px; margin: 0 0 8px; }
  .cab-clinica .cab-logo { max-height: 56px; max-width: 140px; width: auto; height: auto; object-fit: contain; flex: none; }
  .cab-clinica .cab-logo.padrao { width: 40px; height: 40px; }
  .cab-clinica .cab-texto { flex: 1; min-width: 0; }
  .cab-clinica .cab-texto h1 { margin: 0; }
  .cab-clinica .cab-nome { max-height: 56px; max-width: 220px; width: auto; height: auto; object-fit: contain; flex: none; margin-left: auto; }
`;

/** Cabeçalho com o logotipo da clínica à esquerda e a imagem com o nome à direita. */
export function cabecalhoDaClinica(tituloHtml: string, pessoa: PessoaDoRelatorio, marca: MarcaDaClinica): string {
  const logo = marca.logo ? `<img class="cab-logo" src="${marca.logo}" alt="">` : `<img class="cab-logo padrao" src="${iconeDoCabecalho()}" alt="">`;
  const nome = marca.nome ? `<img class="cab-nome" src="${marca.nome}" alt="">` : '';
  return `<div class="cab-clinica">${logo}<div class="cab-texto"><h1>${tituloHtml}</h1><p class="cab-pessoa">${e(nomeEIdade(pessoa))}</p></div>${nome}</div>`;
}
