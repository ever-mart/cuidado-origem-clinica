/**
 * tela-de-acesso.tsx — a moldura das telas sem login (Entrar e Criar conta).
 * No computador, a marca fica à esquerda e o formulário à direita; no celular,
 * o logotipo em cima e o formulário num cartão.
 */
import type { ReactNode } from 'react';
import { Image, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { LogoHorizontal } from '@/componentes/ui/marca';
import { useCores, useTema } from '@/tema/tema';
import { esp, fonte, quebra, raio } from '@/tema/tokens';

const LOGO_NEXXIVA = require('../../assets/marca/nexxiva-logo.png');

function PainelDaMarca() {
  const c = useCores();
  return (
    <View
      style={{ flex: 1, padding: esp[6] + 16, justifyContent: 'space-between', backgroundColor: c.lateral, backgroundImage: `radial-gradient(circle at 20% 15%, ${c.destaque}55, transparent 45%), radial-gradient(circle at 85% 80%, ${c.marca2}55, transparent 45%)` } as object}>
      <LogoHorizontal negativo largura={300} />
      <View style={{ gap: esp[4], maxWidth: 460 }}>
        <Text style={{ color: '#FFFFFF', fontFamily: fonte.titulo, fontSize: 34, lineHeight: 42 }}>A rotina de cuidado dos seus pacientes, num só lugar.</Text>
        <Text style={{ color: c.lateralTexto, fontFamily: fonte.texto, fontSize: 16, lineHeight: 24 }}>
          Equipe, plano de cuidados e registros do dia a dia, com rastreabilidade e a família acompanhando pelo Cuidado em Dia.
        </Text>
      </View>
      {/* Logo oficial da Nexxiva, com fundo transparente (feito para fundo escuro). Proporção 1200 × 405; a margem negativa compensa o respiro da imagem. */}
      <Image source={LOGO_NEXXIVA} accessibilityLabel="Nexxiva — Conecta, Inova, Transforma" style={{ width: 240, height: 81, marginLeft: -13 }} resizeMode="contain" />
    </View>
  );
}

export function TelaDeAcesso({ children }: { children: ReactNode }) {
  const c = useCores();
  const { escuro } = useTema();
  const { width } = useWindowDimensions();

  if (width < quebra.tablet) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: esp[5], alignItems: 'center', paddingTop: esp[6] + 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 400, gap: esp[5], alignItems: 'center' }}>
          <LogoHorizontal largura={240} negativo={escuro} />
          <View style={{ width: '100%', backgroundColor: c.superficie, borderRadius: raio.g, borderWidth: 1, borderColor: c.borda, padding: esp[5] }}>{children}</View>
        </View>
      </ScrollView>
    );
  }
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <PainelDaMarca />
      <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: esp[6] }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}
