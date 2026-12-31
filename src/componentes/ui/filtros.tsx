/**
 * filtros.tsx — escolha entre poucas opções (botões arredondados), com
 * contagem opcional. Serve para filtros de lista e para escolhas de formulário.
 */
import { Pressable, Text, View } from 'react-native';

import { useCores } from '@/tema/tema';
import { esp, fonte, raio } from '@/tema/tokens';

export function Filtros<T extends string>(props: {
  opcoes: readonly { rotulo: string; valor: T; contagem?: number }[];
  valor: T;
  aoEscolher: (v: T) => void;
}) {
  const c = useCores();
  return (
    <View role="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2], maxWidth: '100%' }}>
      {props.opcoes.map((o) => {
        const ativo = o.valor === props.valor;
        return (
          <Pressable
            key={o.valor}
            role="radio"
            aria-checked={ativo}
            onPress={() => props.aoEscolher(o.valor)}
            style={{
              flexDirection: 'row',
              gap: esp[1],
              paddingVertical: 5,
              paddingHorizontal: 12,
              borderRadius: raio.total,
              borderWidth: 1,
              borderColor: ativo ? c.destaque : c.borda,
              backgroundColor: ativo ? c.destaqueSuave : c.superficie,
            }}>
            <Text style={{ color: ativo ? c.destaque : c.texto, fontFamily: fonte.textoMedio, fontSize: 14 }}>{o.rotulo}</Text>
            {o.contagem !== undefined ? <Text style={{ color: c.textoSuave, fontFamily: fonte.texto, fontSize: 14 }}>{o.contagem}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
