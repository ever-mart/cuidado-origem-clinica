/**
 * previa.tsx — a página do relatório semanal dentro do painel (a mesma do PDF),
 * num quadro isolado do resto da tela.
 */
import { createElement } from 'react';

export function PreviaDoSemanal({ html, titulo }: { html: string; titulo: string }) {
  return createElement('iframe', {
    srcDoc: html,
    title: titulo,
    sandbox: '',
    style: { width: '100%', height: 1100, border: '1px solid #D3DCE6', borderRadius: 8, background: '#FFFFFF' },
  });
}
