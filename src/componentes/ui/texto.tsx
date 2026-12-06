/**
 * texto.tsx — títulos e textos com a tipografia do design system
 * (Sora nos títulos, Inter no resto).
 */
import type { ReactNode } from 'react';
import { Text, type TextStyle } from 'react-native';

import { useCores } from '@/tema/tema';
import { fonte, tamanho } from '@/tema/tokens';

type Nivel = 1 | 2 | 3;

export function Titulo({ children, nivel = 1, estilo }: { children: ReactNode; nivel?: Nivel; estilo?: TextStyle }) {
  const c = useCores();
  const tam = nivel === 1 ? tamanho.titulo1 : nivel === 2 ? tamanho.titulo2 : tamanho.titulo3;
  return (
    <Text role="heading" aria-level={nivel} style={[{ fontFamily: nivel === 1 ? fonte.titulo : fonte.tituloMedio, fontSize: tam, color: c.texto, letterSpacing: -0.15 }, estilo]}>
      {children}
    </Text>
  );
}

type Peso = 'normal' | 'medio' | 'forte';

export function Texto({
  children,
  suave,
  peso = 'normal',
  pequeno,
  cor,
  estilo,
  linhas,
}: {
  children: ReactNode;
  suave?: boolean;
  peso?: Peso;
  pequeno?: boolean;
  cor?: string;
  estilo?: TextStyle;
  linhas?: number;
}) {
  const c = useCores();
  const familia = peso === 'forte' ? fonte.textoForte : peso === 'medio' ? fonte.textoMedio : fonte.texto;
  return (
    <Text
      numberOfLines={linhas}
      style={[{ fontFamily: familia, fontSize: pequeno ? tamanho.pequeno : tamanho.texto, lineHeight: pequeno ? 17 : 21, color: cor ?? (suave ? c.textoSuave : c.texto) }, estilo]}>
      {children}
    </Text>
  );
}
