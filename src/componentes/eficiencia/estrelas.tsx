/**
 * estrelas.tsx — a nota de eficiência em 5 estrelas, de meia em meia
 * (escala do Console: (índice − 60) ÷ 8; o servidor manda as estrelas prontas).
 */
import { Star, StarHalf } from 'lucide-react-native';
import { View } from 'react-native';

import { notaBR } from '@/servidor/eficiencia';
import { useCores } from '@/tema/tema';

export function Estrelas({ valor, tamanho = 18 }: { valor: number; tamanho?: number }) {
  const c = useCores();
  const desenho = Math.round(valor * 2) / 2;
  return (
    <View accessibilityLabel={`${notaBR(valor)} de 5 estrelas`} style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ width: tamanho, height: tamanho }}>
          <Star color={c.borda} size={tamanho} strokeWidth={1.8} />
          {desenho >= i - 0.5 ? (
            <View style={{ position: 'absolute', left: 0, top: 0 }}>
              {desenho >= i ? (
                <Star color={c.atencao} fill={c.atencao} size={tamanho} strokeWidth={1.8} />
              ) : (
                <StarHalf color={c.atencao} fill={c.atencao} size={tamanho} strokeWidth={1.8} />
              )}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}
