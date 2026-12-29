/**
 * tela-de-erro.tsx — o que aparece quando uma tela do painel quebra (erro
 * inesperado). Sem ela, o React desmonta tudo e o navegador fica em branco.
 *
 * Usada como ErrorBoundary da raiz (src/app/_layout.tsx): fica FORA do tema e da
 * sessão, por isso lê a paleta direto e não usa useTema nem useSessao.
 */
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, useColorScheme, View } from 'react-native';

import { esp, fonte, PALETAS, raio } from '@/tema/tokens';

export function TelaDeErro({ error, retry }: ErrorBoundaryProps) {
  const c = PALETAS.nexxiva[useColorScheme() === 'dark' ? 'escuro' : 'claro'];

  // Fica no console do navegador, para o suporte descobrir o que foi.
  useEffect(() => {
    console.error('[painel] erro na tela', error);
  }, [error]);

  const atualizar = () => {
    if (typeof globalThis.location?.reload === 'function') globalThis.location.reload();
    else void retry();
  };

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: esp[5], gap: esp[4], backgroundColor: c.fundo }}>
      <Text accessibilityRole="header" style={{ color: c.texto, fontFamily: fonte.titulo, fontSize: 22, textAlign: 'center' }}>
        Não foi possível abrir esta tela
      </Text>
      <Text style={{ color: c.textoSuave, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 420 }}>
        Clique em Atualizar para continuar. Se acontecer de novo, fale com o suporte: contato@nexxiva.com.br.
      </Text>
      <Pressable accessibilityRole="button" onPress={atualizar} style={{ backgroundColor: c.lateral, borderRadius: raio.m, paddingVertical: esp[3], paddingHorizontal: esp[5] }}>
        <Text style={{ color: '#FFFFFF', fontFamily: fonte.textoForte, fontSize: 15 }}>Atualizar</Text>
      </Pressable>
    </View>
  );
}
