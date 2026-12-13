/**
 * grafico.ts — o gráfico de uma série de medições do Relatório do paciente, em
 * SVG (o MESMO desenho na tela e no PDF).
 *
 * Segue o gráfico do "Resumo para a consulta" do app (svgDaSerie): faixa de
 * referência em verde claro, linha azul (na pressão, a diastólica em roxo).
 * A diferença: cada ponto fora da faixa vira um triângulo vermelho (▲ acima,
 * ▼ abaixo) com o valor escrito ao lado, para achar rápido o que fugiu.
 * A faixa desenhada é a da medição mais recente (a de cada ponto fica na tabela).
 */
import { chaveDoDia, inicioDoDia, somarDias } from '@/regras/agenda/dia';
import { CORES_DO_GRAFICO, type SerieDeMedicoes } from '@/regras/relatorios/consulta';

const p2 = (n: number) => String(n).padStart(2, '0');
const ddmm = (t: number) => {
  const d = new Date(t);
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
};
export const numeroBR = (v: number) => (Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10)).replace('.', ',');

export const LARGURA_DO_GRAFICO = 720;
export const ALTURA_DO_GRAFICO = 240;

export function svgDoRelatorio(s: SerieDeMedicoes, largura = LARGURA_DO_GRAFICO, altura = ALTURA_DO_GRAFICO): string {
  const C = CORES_DO_GRAFICO;
  const esq = 44, dir = 16, topo = 18, base = 46;
  const w = largura - esq - dir, h = altura - topo - base;
  const primeira = s.medicoes[0];
  const ultima = s.medicoes[s.medicoes.length - 1];
  const ini = inicioDoDia(chaveDoDia(new Date(primeira.quando))).getTime();
  const fim = inicioDoDia(somarDias(chaveDoDia(new Date(ultima.quando)), 1)).getTime();
  const faixas = [ultima.faixa, ultima.faixaDiastolica];

  const valores: number[] = [];
  for (const m of s.medicoes) {
    valores.push(m.valor);
    if (m.diastolica !== null) valores.push(m.diastolica);
  }
  for (const f of faixas) {
    if (f?.minima != null) valores.push(f.minima);
    if (f?.maxima != null) valores.push(f.maxima);
  }
  let vMin = Math.min(...valores), vMax = Math.max(...valores);
  if (vMin === vMax) { vMin -= 1; vMax += 1; }
  const folga = (vMax - vMin) * 0.14;
  vMin -= folga; vMax += folga;

  const r = (n: number) => Math.round(n * 10) / 10;
  const x = (iso: string) => esq + Math.min(1, Math.max(0, (new Date(iso).getTime() - ini) / Math.max(1, fim - ini))) * w;
  const y = (v: number) => topo + (1 - (v - vMin) / (vMax - vMin)) * h;
  // Atributos padrão do texto; os de `extra` substituem os padrões (atributo repetido deixa o SVG
  // inválido como imagem: o <img> da tela não desenha, só o PDF tolerava).
  const texto = (px: number, py: number, t: string, extra = '') => {
    const attrs = new Map<string, string>([['font-size', '10'], ['fill', C.texto], ['font-family', 'Arial']]);
    for (const [, nome, valor] of extra.matchAll(/([\w-]+)="([^"]*)"/g)) attrs.set(nome, valor);
    const resto = [...attrs].map(([n, v]) => `${n}="${v}"`).join(' ');
    return `<text x="${r(px)}" y="${r(py)}" ${resto}>${t}</text>`;
  };

  const partes: string[] = [`<rect x="0" y="0" width="${largura}" height="${altura}" fill="${C.fundo}"/>`];
  for (const f of faixas) {
    if (!f || (f.minima == null && f.maxima == null)) continue;
    const y1 = y(f.maxima ?? vMax), y2 = y(f.minima ?? vMin);
    partes.push(`<rect x="${esq}" y="${r(y1)}" width="${w}" height="${r(Math.max(1, y2 - y1))}" fill="${C.faixa}" fill-opacity="0.13"/>`);
  }
  // Marcas do eixo Y em números redondos (1, 2, 2,5 ou 5 × 10^n), umas 4 ou 5.
  const bruto = (vMax - vMin) / 5;
  const base10 = 10 ** Math.floor(Math.log10(bruto));
  const passoY = ([1, 2, 2.5, 5, 10].find((m) => m * base10 >= bruto) ?? 10) * base10;
  for (let v = Math.ceil(vMin / passoY) * passoY; v <= vMax; v += passoY) {
    const yy = r(y(v));
    partes.push(`<line x1="${esq}" y1="${yy}" x2="${esq + w}" y2="${yy}" stroke="${C.grade}" stroke-width="1"/>`);
    partes.push(texto(esq - 6, yy + 4, numeroBR(v), 'text-anchor="end" font-size="11"'));
  }
  const dias = Math.max(1, Math.round((fim - ini) / 86_400_000));
  const passo = Math.max(1, Math.ceil(dias / Math.max(2, Math.floor(w / 18))));
  for (let i = 0; i < dias; i += passo) {
    const meio = ini + (i + 0.5) * 86_400_000;
    const px = r(esq + ((meio - ini) / Math.max(1, fim - ini)) * w);
    const py = topo + h + 6;
    partes.push(`<line x1="${px}" y1="${topo + h}" x2="${px}" y2="${topo + h + 3}" stroke="${C.texto}" stroke-width="1"/>`);
    partes.push(texto(px, py, ddmm(meio), `text-anchor="end" dominant-baseline="middle" transform="rotate(-90 ${px} ${py})"`));
  }
  partes.push(`<line x1="${esq}" y1="${topo + h}" x2="${esq + w}" y2="${topo + h}" stroke="${C.texto}" stroke-width="1"/>`);

  type Ponto = { x: number; y: number; valor: number; ind: string | null };
  const sis: Ponto[] = s.medicoes.map((m) => ({ x: x(m.quando), y: y(m.valor), valor: m.valor, ind: m.indicador }));
  const dia: Ponto[] = s.medicoes
    .filter((m) => m.diastolica !== null)
    .map((m) => ({ x: x(m.quando), y: y(m.diastolica as number), valor: m.diastolica as number, ind: m.indicadorDiastolica }));
  const linha = (pts: Ponto[], cor: string) =>
    pts.length > 1 ? `<polyline points="${pts.map((p) => `${r(p.x)},${r(p.y)}`).join(' ')}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round"/>` : '';
  partes.push(linha(sis, C.linha), linha(dia, C.diastolica));

  const raio = s.medicoes.length > 60 ? 2.5 : 3.5;
  // Com muitos pontos fora, o valor fica escrito só nos 24 mais recentes (todos estão na tabela).
  const comValor = new Set([...sis, ...dia].filter((p) => p.ind === 'acima' || p.ind === 'abaixo').slice(-24));
  const ponto = (p: Ponto, cor: string) => {
    if (p.ind === 'acima') {
      const t = `<path d="M${r(p.x)} ${r(p.y - 6)} L${r(p.x + 5.5)} ${r(p.y + 4)} L${r(p.x - 5.5)} ${r(p.y + 4)} Z" fill="${C.fora}"/>`;
      return comValor.has(p) ? t + texto(p.x, p.y - 9, numeroBR(p.valor), `text-anchor="middle" fill="${C.fora}" font-weight="bold"`) : t;
    }
    if (p.ind === 'abaixo') {
      const t = `<path d="M${r(p.x)} ${r(p.y + 6)} L${r(p.x + 5.5)} ${r(p.y - 4)} L${r(p.x - 5.5)} ${r(p.y - 4)} Z" fill="${C.fora}"/>`;
      return comValor.has(p) ? t + texto(p.x, p.y + 17, numeroBR(p.valor), `text-anchor="middle" fill="${C.fora}" font-weight="bold"`) : t;
    }
    return `<circle cx="${r(p.x)}" cy="${r(p.y)}" r="${raio}" fill="${cor}"/>`;
  };
  for (const p of sis) partes.push(ponto(p, C.linha));
  for (const p of dia) partes.push(ponto(p, C.diastolica));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">${partes.join('')}</svg>`;
}

/** O SVG como endereço de imagem (para mostrar na tela com <Image>). */
export const svgComoImagem = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
