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

export const temas = { claro, escuro };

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
