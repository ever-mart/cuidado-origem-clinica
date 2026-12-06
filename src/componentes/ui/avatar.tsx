/**
 * avatar.tsx — iniciais do nome numa cor estável (a mesma pessoa, a mesma cor).
 */
import { Text, View } from 'react-native';

import { fonte } from '@/tema/tokens';

const CORES = ['#2563FF', '#7C3AED', '#0E9F6E', '#D97706', '#DB2777', '#0891B2'];

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter((p) => p.length > 2);
  const usadas = partes.length >= 2 ? [partes[0], partes[partes.length - 1]] : partes.slice(0, 1);
  return usadas.map((p) => p[0].toUpperCase()).join('') || '?';
}

function corDe(chave: string): string {
  let h = 0;
  for (const ch of chave) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CORES[h % CORES.length];
}

export function Avatar({ nome, chave, tamanho = 34 }: { nome: string; chave?: string; tamanho?: number }) {
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: corDe(chave ?? nome), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontFamily: fonte.textoNegrito, fontSize: Math.round(tamanho * 0.36) }}>{iniciais(nome)}</Text>
    </View>
  );
}
