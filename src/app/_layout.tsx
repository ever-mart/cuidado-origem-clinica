/**
 * _layout.tsx — moldura do painel da clínica (cabeçalho, faixa de
 * desenvolvimento e telas).
 */
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';

import { useCores } from '@/componentes/tema';
import { EM_DESENVOLVIMENTO } from '@/servidor/cliente';
import { SessaoProvider } from '@/sessao/sessao';

function Navegacao() {
  const c = useCores();
  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="light" />
      {EM_DESENVOLVIMENTO ? (
        <View style={{ backgroundColor: c.erro, paddingVertical: 2 }}>
          <Text style={{ color: '#FFFFFF', textAlign: 'center', fontSize: 12, fontWeight: '700' }}>Desenvolvimento (dados de teste)</Text>
        </View>
      ) : null}
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.cabecalho },
          headerTintColor: c.cabecalhoTexto,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: c.fundo },
        }}>
        <Stack.Screen name="index" options={{ title: 'Cuidado Origem - Clínica' }} />
        <Stack.Screen name="entrar" options={{ title: 'Entrar' }} />
        <Stack.Screen name="clinica" options={{ title: 'Dados e documentos' }} />
        <Stack.Screen name="equipe" options={{ title: 'Equipe da clínica' }} />
        <Stack.Screen name="convites" options={{ title: 'Convites recebidos' }} />
      </Stack>
    </View>
  );
}

export default function Layout() {
  return (
    <SessaoProvider>
      <Navegacao />
    </SessaoProvider>
  );
}
