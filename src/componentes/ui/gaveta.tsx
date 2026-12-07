/**
 * gaveta.tsx — painel lateral sobre a tela (detalhes e formulários curtos),
 * sem sair da lista. Fecha pelo X, pelo fundo escurecido ou pela tecla Esc.
 * No celular ocupa a largura toda.
 */
import { useEffect, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { BotaoIcone } from '@/componentes/ui/botao';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp, quebra } from '@/tema/tokens';

export function Gaveta(props: { aberta: boolean; titulo: string; subtitulo?: string; aoFechar: () => void; rodape?: ReactNode; children: ReactNode }) {
  const c = useCores();
  const { width } = useWindowDimensions();
  const { aberta, aoFechar } = props;

  useEffect(() => {
    if (!aberta || typeof document === 'undefined') return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aberta, aoFechar]);

  if (!aberta) return null;
  const largura = width < quebra.celular ? width : Math.min(460, width);
  return (
    <View style={{ position: 'fixed' as 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 40, flexDirection: 'row' } as object}>
      <Pressable accessibilityLabel="Fechar" onPress={aoFechar} style={{ flex: 1, backgroundColor: c.veu }} />
      <View
        role="dialog"
        aria-label={props.titulo}
        style={{ width: largura, height: '100%', backgroundColor: c.superficie, borderLeftWidth: 1, borderLeftColor: c.borda, boxShadow: `0 12px 32px ${c.sombra}` } as object}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingVertical: esp[4], paddingHorizontal: esp[5], borderBottomWidth: 1, borderBottomColor: c.borda }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Titulo nivel={2}>{props.titulo}</Titulo>
            {props.subtitulo ? (
              <Texto suave pequeno>
                {props.subtitulo}
              </Texto>
            ) : null}
          </View>
          <BotaoIcone icone="fechar" rotulo="Fechar" onPress={aoFechar} />
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: esp[5], gap: esp[4] }} keyboardShouldPersistTaps="handled">
          {props.children}
        </ScrollView>
        {props.rodape ? (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: esp[2], paddingVertical: esp[4], paddingHorizontal: esp[5], borderTopWidth: 1, borderTopColor: c.borda }}>
            {props.rodape}
          </View>
        ) : null}
      </View>
    </View>
  );
}
