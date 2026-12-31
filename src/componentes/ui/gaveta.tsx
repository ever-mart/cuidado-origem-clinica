/**
 * gaveta.tsx — painel lateral sobre a tela (detalhes e formulários curtos),
 * sem sair da lista. Fecha pelo X, pelo fundo escurecido ou pela tecla Esc.
 * No celular ocupa a largura toda.
 *
 * Abre num Modal: na web ele vai direto para o corpo da página, então a gaveta
 * ocupa sempre a tela inteira, mesmo com a página rolada (dentro do conteúdo,
 * o "position: fixed" ficava preso à área rolada e a gaveta aparecia cortada).
 */
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { BotaoIcone } from '@/componentes/ui/botao';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp, quebra } from '@/tema/tokens';

/** `largura`: no computador, quanto a gaveta ocupa (460 se não disser). */
export function Gaveta(props: { aberta: boolean; titulo: string; subtitulo?: string; aoFechar: () => void; rodape?: ReactNode; largura?: number; children: ReactNode }) {
  const c = useCores();
  const { width } = useWindowDimensions();
  const { aberta, aoFechar } = props;


  if (!aberta) return null;
  const largura = width < quebra.celular ? width : Math.min(props.largura ?? 460, width);
  return (
    <Modal visible transparent animationType="none" onRequestClose={aoFechar}>
    <View style={{ flex: 1, height: '100%', flexDirection: 'row' } as object}>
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
          <BotaoIcone icone="fechar" rotulo="Fechar" dica="esquerda" onPress={aoFechar} />
        </View>
        <ScrollView style={{ flex: 1, overflowX: 'hidden' } as object} contentContainerStyle={{ padding: esp[5], gap: esp[4] }} keyboardShouldPersistTaps="handled">
          {props.children}
        </ScrollView>
        {props.rodape ? (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: esp[2], paddingVertical: esp[4], paddingHorizontal: esp[5], borderTopWidth: 1, borderTopColor: c.borda }}>
            {props.rodape}
          </View>
        ) : null}
      </View>
    </View>
    </Modal>
  );
}
