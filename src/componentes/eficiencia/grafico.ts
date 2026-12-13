/**
 * grafico.ts — evolução da eficiência (um ponto por semana) em SVG, com as
 * linhas de Excelente (95), Bom (90) e Atenção (80).
 */
import { CORES_DO_GRAFICO } from '@/regras/relatorios/consulta';
import type { PontoDoHistorico } from '@/servidor/eficiencia';

export const LARGURA = 720;
export const ALTURA = 220;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

export function svgDaEvolucao(pontos: readonly PontoDoHistorico[], largura = LARGURA, altura = ALTURA): string {
  const C = CORES_DO_GRAFICO;
  const com = pontos.filter((p): p is { dia: string; indice: number } => p.indice !== null);
  const esq = 40, dir = 16, topo = 14, base = 30;
  const w = largura - esq - dir, h = altura - topo - base;
  const minimo = Math.min(70, ...com.map((p) => Math.floor((p.indice - 5) / 10) * 10));
  const y = (v: number) => topo + h - ((v - minimo) / (100 - minimo)) * h;
  const x = (i: number) => esq + (pontos.length <= 1 ? w / 2 : (i / (pontos.length - 1)) * w);
  const partes: string[] = [`<rect width="${largura}" height="${altura}" fill="${C.fundo}"/>`];
  for (let v = minimo; v <= 100; v += 10) {
    partes.push(`<line x1="${esq}" x2="${esq + w}" y1="${y(v)}" y2="${y(v)}" stroke="${C.grade}" stroke-width="1"/>`);
    partes.push(`<text x="${esq - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="${C.texto}" font-family="Inter, Arial, sans-serif">${v}</text>`);
  }
  for (const [v, rotulo] of [[95, 'Excelente'], [90, 'Bom'], [80, 'Atenção']] as const) {
    if (v < minimo) continue;
    partes.push(`<line x1="${esq}" x2="${esq + w}" y1="${y(v)}" y2="${y(v)}" stroke="${C.faixa}" stroke-dasharray="4 4" stroke-width="1"/>`);
    partes.push(`<text x="${esq + w - 2}" y="${y(v) - 3}" font-size="10" text-anchor="end" fill="${C.faixa}" font-family="Inter, Arial, sans-serif">${esc(rotulo)}</text>`);
  }
  const passo = Math.max(1, Math.ceil(pontos.length / 8));
  pontos.forEach((p, i) => {
    if (i % passo === 0 || i === pontos.length - 1)
      partes.push(`<text x="${x(i)}" y="${altura - 10}" font-size="11" text-anchor="middle" fill="${C.texto}" font-family="Inter, Arial, sans-serif">${ddmm(p.dia)}</text>`);
  });
  // Linha só entre semanas com nota (semana sem nota quebra a linha).
  let trecho: string[] = [];
  const fechar = () => {
    if (trecho.length > 1) partes.push(`<polyline points="${trecho.join(' ')}" fill="none" stroke="${C.linha}" stroke-width="2"/>`);
    trecho = [];
  };
  pontos.forEach((p, i) => {
    if (p.indice === null) return fechar();
    trecho.push(`${x(i)},${y(p.indice)}`);
  });
  fechar();
  pontos.forEach((p, i) => {
    if (p.indice !== null) partes.push(`<circle cx="${x(i)}" cy="${y(p.indice)}" r="3.5" fill="${C.linha}"/>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}" width="${largura}" height="${altura}">${partes.join('')}</svg>`;
}
