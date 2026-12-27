/**
 * botao.tsx — Botao (primario, secundario, discreto, perigo) e BotaoIcone.
 * Um só botão primário por área.
 */
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, type PressableStateCallbackType } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio } from '@/tema/tokens';

export type VarianteDeBotao = 'primario' | 'secundario' | 'discreto' | 'perigo';

/** O react-native-web informa também "hovered" no estado do Pressable. */
type Estado = PressableStateCallbackType & { hovered?: boolean };

export function Botao(props: {
  titulo: string;
  onPress: () => void;
  variante?: VarianteDeBotao;
  icone?: NomeDoIcone;
  pequeno?: boolean;
  ocupado?: boolean;
  desabilitado?: boolean;
  largo?: boolean;
}) {
  const c = useCores();
  const v = props.variante ?? 'primario';
  const inativo = props.desabilitado || props.ocupado;
  const cores = {
    primario: { fundo: c.destaque, texto: c.destaqueTexto, borda: c.destaque, fundoHover: c.destaque },
    secundario: { fundo: c.superficie, texto: c.texto, borda: c.borda, fundoHover: c.superficie2 },
    discreto: { fundo: 'transparent', texto: c.destaque, borda: 'transparent', fundoHover: c.destaqueSuave },
    perigo: { fundo: c.perigo, texto: '#FFFFFF', borda: c.perigo, fundoHover: c.perigo },
  }[v];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inativo, busy: !!props.ocupado }}
      disabled={inativo}
      onPress={props.onPress}
      style={(s: Estado) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: esp[2],
        alignSelf: props.largo ? 'stretch' : 'flex-start',
        paddingVertical: props.pequeno ? 5 : 9,
        paddingHorizontal: props.pequeno ? 10 : 14,
        borderRadius: raio.m,
        borderWidth: 1,
        borderColor: cores.borda,
        backgroundColor: s.hovered && !inativo ? cores.fundoHover : cores.fundo,
        opacity: inativo ? 0.5 : s.pressed ? 0.85 : s.hovered && (v === 'primario' || v === 'perigo') ? 0.92 : 1,
      })}>
      {props.ocupado ? <ActivityIndicator size="small" color={cores.texto} /> : props.icone ? <Icone nome={props.icone} cor={cores.texto} tamanho={props.pequeno ? 15 : 17} /> : null}
      <Text style={{ color: cores.texto, fontFamily: fonte.textoForte, fontSize: props.pequeno ? 13 : 14 }}>{props.titulo}</Text>
    </Pressable>
  );
}

/**
 * Botão só com ícone. Ao passar o mouse (ou focar pelo teclado), mostra uma dica com o
 * rótulo logo abaixo (pedido do Everson em 26/12/2026). `dica` escolhe para que lado a
 * dica cresce: no centro (padrão) ou para a esquerda, no canto direito da tela.
 */
export function BotaoIcone(props: {
  icone: NomeDoIcone;
  rotulo: string;
  onPress: () => void;
  cor?: string;
  marcado?: boolean;
  dica?: 'centro' | 'esquerda';
}) {
  const c = useCores();
  const [mostrar, setMostrar] = useState(false);
  const esquerda = props.dica === 'esquerda';
  return (
    <View style={{ position: 'relative', zIndex: mostrar ? 20 : undefined }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.rotulo}
        onPress={props.onPress}
        onHoverIn={() => setMostrar(true)}
        onHoverOut={() => setMostrar(false)}
        onFocus={() => setMostrar(true)}
        onBlur={() => setMostrar(false)}
        style={(s: Estado) => ({ width: 36, height: 36, borderRadius: raio.m, alignItems: 'center', justifyContent: 'center', backgroundColor: s.hovered ? c.superficie2 : 'transparent' })}>
        <Icone nome={props.icone} cor={props.cor ?? c.textoSuave} />
        {props.marcado ? (
          <View style={{ position: 'absolute', top: 7, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: c.perigo, borderWidth: 2, borderColor: c.superficie }} />
        ) : null}
      </Pressable>
      {mostrar ? (
        <View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: 40, paddingHorizontal: esp[2], paddingVertical: 4, borderRadius: raio.p, backgroundColor: c.texto },
            esquerda ? { right: 0 } : { left: 18, transform: [{ translateX: '-50%' as unknown as number }] },
          ]}>
          <Text style={{ color: c.superficie, fontFamily: fonte.textoMedio, fontSize: 12, whiteSpace: 'nowrap' } as object} numberOfLines={1}>
            {props.rotulo}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
