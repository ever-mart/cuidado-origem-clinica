/**
 * pagina.tsx — o miolo de cada tela: rolagem, largura máxima, título,
 * subtítulo e ações à direita.
 */
import type { ReactNode } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { Texto, Titulo } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp, quebra } from '@/tema/tokens';

/** `larga`: usa mais da largura da tela (Início, 19/12/2026). */
export function Pagina({ titulo, subtitulo, acoes, children, estreita, larga }: { titulo?: string; subtitulo?: string; acoes?: ReactNode; children: ReactNode; estreita?: boolean; larga?: boolean }) {
  const c = useCores();
  const { width } = useWindowDimensions();
  const celular = width < quebra.celular;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: celular ? esp[4] : esp[5], alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', maxWidth: estreita ? 720 : larga ? 1680 : 1280, gap: esp[5] }}>
        {titulo ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: esp[3] }}>
            <View style={{ flexShrink: 1, gap: esp[1] }}>
              <Titulo>{titulo}</Titulo>
              {subtitulo ? <Texto suave>{subtitulo}</Texto> : null}
            </View>
            {acoes ? <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>{acoes}</View> : null}
          </View>
        ) : null}
        {children}
      </View>
    </ScrollView>
  );
}

/** Duas colunas no computador (principal maior), uma no celular/tablet. */
export function DuasColunas({ principal, lateral }: { principal: ReactNode; lateral: ReactNode }) {
  const { width } = useWindowDimensions();
  if (width < quebra.tablet) {
    return (
      <View style={{ gap: esp[5] }}>
        {principal}
        {lateral}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap: esp[5], alignItems: 'flex-start' }}>
      <View style={{ flex: 1.6, gap: esp[5], minWidth: 0 }}>{principal}</View>
      <View style={{ flex: 1, gap: esp[5], minWidth: 0 }}>{lateral}</View>
    </View>
  );
}
