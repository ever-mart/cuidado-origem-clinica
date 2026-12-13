/**
 * grafico-na-tela.tsx — mostra na tela o SVG do gráfico (o mesmo do PDF).
 *
 * O painel é só web: usa um <img> do navegador com o SVG como endereço de
 * dados. (O <Image> do React Native Web não desenhava o SVG: ficava em branco.)
 */
import { createElement } from 'react';

import { svgComoImagem } from './grafico';

export function GraficoSvg({ svg, descricao }: { svg: string; descricao: string }) {
  return createElement('img', {
    src: svgComoImagem(svg),
    alt: descricao,
    style: { display: 'block', width: '100%', height: 'auto' },
  });
}
