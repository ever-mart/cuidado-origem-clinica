/**
 * abas.tsx — abas de uma página (ex.: o paciente: Contrato, Família, Registros…).
 * Abas ainda não disponíveis aparecem com a etiqueta da etapa em que chegam.
 */
import { Pressable, Text, View, type PressableStateCallbackType } from 'react-native';

import { useCores } from '@/tema/tema';
import { esp, fonte } from '@/tema/tokens';

type Estado = PressableStateCallbackType & { hovered?: boolean };

export function Abas<T extends string>(props: { abas: readonly { rotulo: string; valor: T; emBreve?: string }[]; valor: T; aoEscolher: (v: T) => void }) {
  const c = useCores();
  return (
    // As abas quebram de linha quando não cabem (antes rolavam de lado, sem barra, e as últimas ficavam escondidas).
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.borda }}>
      <View role="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[1] }}>
        {props.abas.map((a) => {
          const ativa = a.valor === props.valor;
          return (
            <Pressable
              key={a.valor}
              role="tab"
              aria-selected={ativa}
              onPress={() => props.aoEscolher(a.valor)}
              style={(s: Estado) => ({
                paddingVertical: 10,
                paddingHorizontal: 14,
                borderBottomWidth: 2,
                borderBottomColor: ativa ? c.destaque : 'transparent',
                marginBottom: -1,
                backgroundColor: s.hovered && !ativa ? c.superficie2 : 'transparent',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              })}>
              <Text style={{ color: ativa ? c.destaque : c.textoSuave, fontFamily: fonte.textoForte, fontSize: 14 }}>{a.rotulo}</Text>
              {a.emBreve ? <Text style={{ color: c.textoSuave, fontFamily: fonte.texto, fontSize: 11 }}>{a.emBreve}</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
