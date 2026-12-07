/**
 * tabela.tsx — lista em colunas (pacientes, equipe…). Cada coluna diz o seu
 * peso de largura e a prioridade: no celular só ficam as de prioridade 1, no
 * tablet as de 1 e 2. Clicar na linha chama `aoEscolher`.
 */
import type { ReactNode } from 'react';
import { Pressable, Text, View, useWindowDimensions, type PressableStateCallbackType } from 'react-native';

import { Icone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { esp, fonte, quebra } from '@/tema/tokens';

type Estado = PressableStateCallbackType & { hovered?: boolean };

export type Coluna<T> = { titulo: string; peso?: number; prioridade?: 1 | 2 | 3; celula: (linha: T) => ReactNode };

export function Tabela<T>(props: { colunas: Coluna<T>[]; linhas: T[]; chave: (l: T) => string; aoEscolher?: (l: T) => void; selecionada?: string | null }) {
  const c = useCores();
  const { width } = useWindowDimensions();
  const maxPrioridade = width < quebra.celular ? 1 : width < quebra.tablet ? 2 : 3;
  const colunas = props.colunas.filter((k) => (k.prioridade ?? 1) <= maxPrioridade);
  return (
    <View role="table">
      <View role="row" style={{ flexDirection: 'row', paddingHorizontal: esp[5], paddingVertical: esp[2], borderBottomWidth: 1, borderBottomColor: c.borda, gap: esp[3] }}>
        {colunas.map((k) => (
          <Text key={k.titulo} role="columnheader" style={{ flex: k.peso ?? 1, color: c.textoSuave, fontFamily: fonte.textoForte, fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase' }}>
            {k.titulo}
          </Text>
        ))}
        {props.aoEscolher ? <View style={{ width: 18 }} /> : null}
      </View>
      {props.linhas.map((l) => {
        const id = props.chave(l);
        const marcada = props.selecionada === id;
        return (
          <Pressable
            key={id}
            role="row"
            disabled={!props.aoEscolher}
            onPress={() => props.aoEscolher?.(l)}
            style={(s: Estado) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: esp[3],
              paddingHorizontal: esp[5],
              paddingVertical: esp[3],
              borderBottomWidth: 1,
              borderBottomColor: c.borda,
              backgroundColor: marcada ? c.destaqueSuave : s.hovered && props.aoEscolher ? c.superficie2 : 'transparent',
            })}>
            {colunas.map((k) => (
              <View key={k.titulo} role="cell" style={{ flex: k.peso ?? 1, minWidth: 0 }}>
                {k.celula(l)}
              </View>
            ))}
            {props.aoEscolher ? <Icone nome="seta" cor={c.textoSuave} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
