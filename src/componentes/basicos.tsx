/**
 * basicos.tsx — peças de tela usadas em todo o painel (vindas do Nexxiva Console).
 */
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useCores } from '@/componentes/tema';

/** Tela com rolagem e largura limitada (fica boa no computador e no celular). */
export function Tela({ children }: { children: ReactNode }) {
  const c = useCores();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: 16, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', maxWidth: 900, gap: 12 }}>{children}</View>
    </ScrollView>
  );
}

export function Titulo({ children }: { children: ReactNode }) {
  const c = useCores();
  return <Text style={{ fontSize: 22, fontWeight: '700', color: c.texto }}>{children}</Text>;
}

export function Texto({ children, suave }: { children: ReactNode; suave?: boolean }) {
  const c = useCores();
  return <Text style={{ fontSize: 15, lineHeight: 21, color: suave ? c.textoSuave : c.texto }}>{children}</Text>;
}

export function Cartao({ children, onPress, destaque }: { children: ReactNode; onPress?: () => void; destaque?: boolean }) {
  const c = useCores();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({
        backgroundColor: c.cartao,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: destaque ? c.destaque : c.borda,
        borderLeftWidth: destaque ? 4 : 1,
        padding: 14,
        gap: 6,
        opacity: pressed ? 0.8 : 1,
      })}>
      {children}
    </Pressable>
  );
}

export function Botao(props: { titulo: string; onPress: () => void; ocupado?: boolean; desabilitado?: boolean; secundario?: boolean; perigo?: boolean }) {
  const c = useCores();
  const inativo = props.desabilitado || props.ocupado;
  const fundo = props.secundario ? 'transparent' : props.perigo ? c.erro : c.acao;
  const cor = props.secundario ? (props.perigo ? c.erro : c.destaque) : c.acaoTexto;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inativo, busy: props.ocupado }}
      disabled={inativo}
      onPress={props.onPress}
      style={({ pressed }) => ({
        backgroundColor: fundo,
        borderWidth: props.secundario ? 1.5 : 0,
        borderColor: cor,
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 18,
        alignItems: 'center',
        opacity: inativo ? 0.5 : pressed ? 0.85 : 1,
      })}>
      {props.ocupado ? <ActivityIndicator color={cor} /> : <Text style={{ color: cor, fontWeight: '700', fontSize: 15 }}>{props.titulo}</Text>}
    </Pressable>
  );
}

export function Campo(props: TextInputProps & { rotulo: string }) {
  const c = useCores();
  const { rotulo, style, ...resto } = props;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.texto, fontWeight: '600' }}>{rotulo}</Text>
      <TextInput
        placeholderTextColor={c.textoSuave}
        accessibilityLabel={rotulo}
        style={[
          { borderWidth: 1, borderColor: c.borda, borderRadius: 10, padding: 12, fontSize: 16, color: c.texto, backgroundColor: c.cartao },
          style,
        ]}
        {...resto}
      />
    </View>
  );
}

export function Aviso({ tipo, texto }: { tipo: 'erro' | 'pendente' | 'sucesso'; texto: string }) {
  const c = useCores();
  const cor = tipo === 'erro' ? c.erro : tipo === 'pendente' ? c.pendente : c.sucesso;
  const fundo = tipo === 'erro' ? c.erroFundo : tipo === 'pendente' ? c.pendenteFundo : c.sucessoFundo;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: fundo, borderColor: cor, borderWidth: 1, borderRadius: 10, padding: 12 }}>
      <Text style={{ color: cor, lineHeight: 20 }}>{texto}</Text>
    </View>
  );
}

export function Etiqueta({ texto, cor }: { texto: string; cor: string }) {
  return (
    <View style={{ borderColor: cor, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <Text style={{ color: cor, fontSize: 12, fontWeight: '700' }}>{texto}</Text>
    </View>
  );
}

/** Escolha entre poucas opções (botões arredondados). */
export function Opcoes<T extends string | number>(props: {
  opcoes: readonly { rotulo: string; valor: T }[];
  valor: T;
  aoEscolher: (v: T) => void;
}) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      {props.opcoes.map((o) => {
        const ativo = o.valor === props.valor;
        return (
          <Pressable
            key={String(o.valor)}
            accessibilityRole="radio"
            accessibilityState={{ checked: ativo }}
            onPress={() => props.aoEscolher(o.valor)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              borderWidth: 1.5,
              borderColor: c.destaque,
              backgroundColor: ativo ? c.destaque : 'transparent',
            }}>
            <Text style={{ color: ativo ? c.acaoTexto : c.destaque, fontWeight: '700' }}>{o.rotulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
