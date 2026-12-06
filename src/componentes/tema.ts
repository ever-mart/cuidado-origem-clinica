/**
 * tema.ts — cores do painel da clínica (as mesmas do Nexxiva Console) (claro e escuro, segue o sistema).
 */
import { useColorScheme } from 'react-native';

const claro = {
  fundo: '#F4F6FA',
  cartao: '#FFFFFF',
  borda: '#D9DEE7',
  texto: '#0E1A2B',
  textoSuave: '#5B6678',
  destaque: '#0E7C86',
  acao: '#0E7C86',
  acaoTexto: '#FFFFFF',
  erro: '#B42318',
  erroFundo: '#FDECEA',
  pendente: '#9A6700',
  pendenteFundo: '#FFF4D6',
  sucesso: '#1A7F37',
  sucessoFundo: '#E6F4EA',
  minhaMensagem: '#E3F2F3',
  cabecalho: '#0B1F3A',
  cabecalhoTexto: '#FFFFFF',
};

const escuro: typeof claro = {
  fundo: '#0A0F1A',
  cartao: '#131C2B',
  borda: '#24324A',
  texto: '#E8EDF5',
  textoSuave: '#9AA6B8',
  destaque: '#3CC3CD',
  acao: '#16A3AE',
  acaoTexto: '#04121A',
  erro: '#FF8A80',
  erroFundo: '#3A1414',
  pendente: '#F2C14E',
  pendenteFundo: '#3A2F10',
  sucesso: '#6FD08C',
  sucessoFundo: '#12301C',
  minhaMensagem: '#12333A',
  cabecalho: '#0B1F3A',
  cabecalhoTexto: '#FFFFFF',
};

export type Cores = typeof claro;

export function useCores(): Cores {
  return useColorScheme() === 'dark' ? escuro : claro;
}

/** "22/11/2026 14:05" no fuso do aparelho. */
export function dataHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
