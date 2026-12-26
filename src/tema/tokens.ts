/**
 * tokens.ts — a fonte única das decisões visuais do painel (docs/design-system.md).
 * Os nomes são os mesmos das variáveis do protótipo (docs/prototipo/index.html):
 * `cores.destaque` = `--cor-destaque`. Nenhuma cor, raio ou espaço solto nas telas.
 */

const claro = {
  fundo: '#F6F7FB',
  superficie: '#FFFFFF',
  superficie2: '#F1F3F9',
  borda: '#E3E7EF',
  // Campos de digitação: fundo próprio e borda forte, para se destacarem do cartão.
  campoFundo: '#EEF3FF',
  campoBorda: '#7485AE',
  texto: '#0B1220',
  textoSuave: '#5A6478',
  destaque: '#2563FF',
  destaqueSuave: '#E8EEFF',
  destaqueTexto: '#FFFFFF',
  marca2: '#7C3AED',
  marca3: '#E100FF',
  sucesso: '#13804B',
  sucessoSuave: '#E5F5EC',
  atencao: '#9A6200',
  atencaoSuave: '#FFF3D6',
  perigo: '#C2261C',
  perigoSuave: '#FDE9E7',
  info: '#2563FF',
  infoSuave: '#E8EEFF',
  lateral: '#0A0F1C',
  lateralTexto: '#C9D1E3',
  lateralAtivo: '#18213A',
  lateralBorda: '#1E2944',
  sombra: 'rgba(11, 18, 32, 0.18)',
  veu: 'rgba(6, 10, 20, 0.35)',
};

export type Cores = typeof claro;

const escuro: Cores = {
  ...claro,
  fundo: '#0A0F1C',
  superficie: '#111827',
  superficie2: '#172033',
  borda: '#243049',
  campoFundo: '#1C2945',
  campoBorda: '#7488B8',
  texto: '#E8EDF7',
  textoSuave: '#98A3BA',
  destaque: '#5B8CFF',
  destaqueSuave: '#1A2747',
  destaqueTexto: '#06102A',
  sucesso: '#4CC38A',
  sucessoSuave: '#10291D',
  atencao: '#F2C14E',
  atencaoSuave: '#33280C',
  perigo: '#FF8A80',
  perigoSuave: '#3A1513',
  info: '#5B8CFF',
  infoSuave: '#1A2747',
  lateral: '#060A14',
  lateralAtivo: '#141C30',
  sombra: 'rgba(0, 0, 0, 0.5)',
  veu: 'rgba(0, 0, 0, 0.55)',
};

/*
 * Paletas (as mesmas do app Cuidado em Dia: src/tema/paletas.ts de lá), cada uma
 * com versão clara e escura. A pessoa escolhe em Configurações. Nexxiva é o padrão.
 */

/** Cuidado em Dia: azul-marinho e verde-água, as cores do logo do app. */
const cuidadoClaro: Cores = {
  ...claro,
  fundo: '#F3F6F9',
  superficie2: '#E8EEF4',
  borda: '#D3DCE6',
  campoFundo: '#EAF6F5',
  campoBorda: '#64838F',
  texto: '#0B1B33',
  textoSuave: '#56657A',
  destaque: '#0E7C77',
  destaqueSuave: '#E3F6F4',
  destaqueTexto: '#FFFFFF',
  marca2: '#0E9C96',
  marca3: '#0B3672',
  sucesso: '#2E7D32',
  sucessoSuave: '#E8F5E9',
  atencao: '#8A5300',
  atencaoSuave: '#FFF3DC',
  perigo: '#C62828',
  perigoSuave: '#FDECEC',
  info: '#0E7C77',
  infoSuave: '#E3F6F4',
  lateral: '#0B1B33',
  lateralTexto: '#C9D6E8',
  lateralAtivo: '#13305A',
  lateralBorda: '#1E3A66',
};

const cuidadoEscuro: Cores = {
  ...escuro,
  fundo: '#0A0F1C',
  superficie: '#141B2D',
  superficie2: '#1B2740',
  borda: '#27324B',
  campoFundo: '#1C3148',
  campoBorda: '#7391AD',
  texto: '#F2F4F7',
  textoSuave: '#A3AEC2',
  destaque: '#5EDDD3',
  destaqueSuave: '#123B3E',
  destaqueTexto: '#0A0F1C',
  marca2: '#1FC8BC',
  marca3: '#0B3672',
  sucesso: '#66BB6A',
  sucessoSuave: '#16301C',
  atencao: '#FFB74D',
  atencaoSuave: '#3A2A12',
  perigo: '#FF6B6B',
  perigoSuave: '#3A1A1F',
  info: '#5EDDD3',
  infoSuave: '#123B3E',
};

/** Alto contraste: preto, branco e azul forte, para quem enxerga pouco. */
const contrasteClaro: Cores = {
  ...claro,
  fundo: '#FFFFFF',
  superficie: '#FFFFFF',
  superficie2: '#E6E6E6',
  borda: '#000000',
  campoFundo: '#E6ECF7',
  campoBorda: '#000000',
  texto: '#000000',
  textoSuave: '#1F1F1F',
  destaque: '#0033A0',
  destaqueSuave: '#E6ECF7',
  destaqueTexto: '#FFFFFF',
  marca2: '#0033A0',
  marca3: '#0033A0',
  sucesso: '#005A00',
  sucessoSuave: '#E3F1E3',
  atencao: '#000000',
  atencaoSuave: '#FFE680',
  perigo: '#B00000',
  perigoSuave: '#FBE3E3',
  info: '#0033A0',
  infoSuave: '#E6ECF7',
  lateral: '#000000',
  lateralTexto: '#FFFFFF',
  lateralAtivo: '#1A1A1A',
  lateralBorda: '#FFFFFF',
  sombra: 'rgba(0, 0, 0, 0.35)',
  veu: 'rgba(0, 0, 0, 0.6)',
};

const contrasteEscuro: Cores = {
  ...contrasteClaro,
  fundo: '#000000',
  superficie: '#0A0A0A',
  superficie2: '#1A1A1A',
  borda: '#FFFFFF',
  campoFundo: '#1A2440',
  campoBorda: '#FFFFFF',
  texto: '#FFFFFF',
  textoSuave: '#E6E6E6',
  destaque: '#9DB8FF',
  destaqueSuave: '#1A2440',
  destaqueTexto: '#000000',
  marca2: '#9DB8FF',
  marca3: '#9DB8FF',
  sucesso: '#8CE68C',
  sucessoSuave: '#0F2A0F',
  atencao: '#FFE680',
  atencaoSuave: '#2E2600',
  perigo: '#FF8A8A',
  perigoSuave: '#3A0F0F',
  info: '#9DB8FF',
  infoSuave: '#1A2440',
  sombra: 'rgba(0, 0, 0, 0.6)',
  veu: 'rgba(0, 0, 0, 0.7)',
};

export type NomeDaPaleta = 'nexxiva' | 'cuidado' | 'contraste';

export const PALETAS: Record<NomeDaPaleta, { titulo: string; descricao: string; claro: Cores; escuro: Cores }> = {
  nexxiva: { titulo: 'Nexxiva', descricao: 'Azul elétrico e violeta, a paleta da Nexxiva.', claro, escuro },
  cuidado: { titulo: 'Cuidado em Dia', descricao: 'Azul-marinho e verde-água, as cores do app.', claro: cuidadoClaro, escuro: cuidadoEscuro },
  contraste: { titulo: 'Alto contraste', descricao: 'Preto, branco e azul forte, para quem enxerga pouco.', claro: contrasteClaro, escuro: contrasteEscuro },
};

export const ORDEM_DAS_PALETAS: NomeDaPaleta[] = ['nexxiva', 'cuidado', 'contraste'];

/** Espaço (px): esp[1]..esp[6] = 4, 8, 12, 16, 24, 32. */
export const esp = [0, 4, 8, 12, 16, 24, 32] as const;

export const raio = { p: 6, m: 10, g: 14, total: 999 } as const;

/** Famílias carregadas em src/app/_layout.tsx (useFonts). */
export const fonte = {
  titulo: 'Sora_700Bold',
  tituloMedio: 'Sora_600SemiBold',
  texto: 'Inter_400Regular',
  textoMedio: 'Inter_500Medium',
  textoForte: 'Inter_600SemiBold',
  textoNegrito: 'Inter_700Bold',
} as const;

export const tamanho = { titulo1: 24, titulo2: 16, titulo3: 14, texto: 14, pequeno: 12, indicador: 28 } as const;

/** Larguras em que o layout muda (px). */
export const quebra = { celular: 760, tablet: 1100 } as const;

export type Tom = 'sucesso' | 'atencao' | 'perigo' | 'info' | 'neutra';

/** Cor forte e fundo suave de cada tom de situação. */
export function corDoTom(c: Cores, tom: Tom): { cor: string; fundo: string } {
  switch (tom) {
    case 'sucesso':
      return { cor: c.sucesso, fundo: c.sucessoSuave };
    case 'atencao':
      return { cor: c.atencao, fundo: c.atencaoSuave };
    case 'perigo':
      return { cor: c.perigo, fundo: c.perigoSuave };
    case 'info':
      return { cor: c.info, fundo: c.infoSuave };
    default:
      return { cor: c.textoSuave, fundo: c.superficie2 };
  }
}
