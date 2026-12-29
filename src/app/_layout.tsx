/**
 * _layout.tsx — raiz do painel: fontes (Sora e Inter), tema, avisos e sessão.
 * As telas com login ficam em (painel)/, dentro da Moldura; /entrar fica fora.
 */
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Sora_600SemiBold } from '@expo-google-fonts/sora/600SemiBold';
import { Sora_700Bold } from '@expo-google-fonts/sora/700Bold';
import { useFonts } from 'expo-font';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';

import { AvisosProvider } from '@/componentes/ui/avisos';
import { EM_DESENVOLVIMENTO } from '@/servidor/cliente';
import { SessaoProvider } from '@/sessao/sessao';
import { TemaProvider, useTema } from '@/tema/tema';
import { fonte } from '@/tema/tokens';

// Erro inesperado em qualquer tela: aviso com o botão "Atualizar", em vez de tela em branco.
export { TelaDeErro as ErrorBoundary } from '@/componentes/tela-de-erro';

function Conteudo() {
  const { cores: c, escuro } = useTema();
  return (
    <View style={{ flex: 1, backgroundColor: c.fundo }}>
      <StatusBar style={escuro ? 'light' : 'dark'} />
      {EM_DESENVOLVIMENTO ? (
        <View style={{ backgroundColor: c.perigo, paddingVertical: 2 }}>
          <Text style={{ color: '#FFFFFF', textAlign: 'center', fontSize: 12, fontFamily: fonte.textoNegrito }}>Desenvolvimento (dados de teste)</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Slot />
      </View>
    </View>
  );
}

export default function Raiz() {
  const [carregadas, erro] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Sora_600SemiBold, Sora_700Bold });
  // Sem as fontes (erro), segue com as do sistema em vez de travar a tela.
  if (!carregadas && !erro) return null;
  return (
    <TemaProvider>
      <AvisosProvider>
        <SessaoProvider>
          <Conteudo />
        </SessaoProvider>
      </AvisosProvider>
    </TemaProvider>
  );
}
