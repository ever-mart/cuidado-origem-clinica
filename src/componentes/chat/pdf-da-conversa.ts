/**
 * pdf-da-conversa.ts — uma conversa de Mensagens (Equipe ou Suporte Nexxiva)
 * em PDF, no padrão dos relatórios do painel (logotipo da clínica no alto e o
 * rodapé do Cuidado em Dia). Abre a janela de impressão do navegador, onde se
 * escolhe "Salvar como PDF" (limpar-conversa.tsx). Usado antes de limpar a conversa.
 */
import { cabecalhoDaClinica, CSS_DA_MARCA_DA_CLINICA, paginasDaClinica } from '@/componentes/relatorios/marca-da-clinica';
import { CSS_DA_MARCA } from '@/marca/relatorios';
import { dataHora, escaparHtml as e } from '@/regras/chat/pdf';
import { CSS_DA_CONSULTA } from '@/regras/relatorios/consulta';
import type { LogoDaClinica } from '@/servidor/marca-clinica';

export type MensagemParaPdf = { autor: string; texto: string; em: string; minha: boolean; nota?: string };

const CSS = `
  .msg { border: 1px solid #D3DCE6; border-radius: 8px; padding: 6px 10px; margin: 0 0 6px; page-break-inside: avoid; }
  .msg.minha { background: #F2F6FC; margin-left: 12%; }
  .msg:not(.minha) { margin-right: 12%; }
  .msg .topo { display: flex; justify-content: space-between; gap: 12px; color: #0B3672; font-size: 11px; margin-bottom: 2px; }
  .msg .topo span { color: #56657A; }
  .msg .texto { white-space: pre-wrap; }
  .msg .nota { color: #56657A; font-size: 11px; margin-top: 2px; }
`;

export function htmlDaConversa(entrada: { titulo: string; clinica: string; logo: LogoDaClinica; mensagens: readonly MensagemParaPdf[]; geradoEm: Date }): string {
  const linhas = entrada.mensagens
    .map(
      (m) => `<div class="msg${m.minha ? ' minha' : ''}">
  <div class="topo"><b>${e(m.autor)}</b><span>${e(dataHora(m.em))}</span></div>
  ${m.texto ? `<div class="texto">${e(m.texto)}</div>` : ''}${m.nota ? `<div class="nota">${e(m.nota)}</div>` : ''}
</div>`
    )
    .join('\n');
  const total = entrada.mensagens.length;
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${e(entrada.titulo)} · ${e(entrada.clinica)}</title>
<style>${CSS_DA_CONSULTA}${CSS_DA_MARCA}${CSS_DA_MARCA_DA_CLINICA}${CSS}</style></head><body>
${paginasDaClinica(
  `${cabecalhoDaClinica(e(entrada.titulo), entrada.clinica, entrada.logo)}
<p class="sub">${total} ${total === 1 ? 'mensagem' : 'mensagens'}${total ? ` · de ${e(dataHora(entrada.mensagens[0].em))} a ${e(dataHora(entrada.mensagens[total - 1].em))}` : ''}</p>
${linhas || '<p class="sus">Nenhuma mensagem.</p>'}`,
  dataHora(entrada.geradoEm)
)}
</body></html>`;
}

