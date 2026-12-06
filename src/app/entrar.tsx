/**
 * entrar.tsx — login por CPF e senha (a mesma conta do app Cuidado em Dia).
 * Navegador novo para a conta: o servidor manda um código por e-mail, que a
 * pessoa digita aqui. Criar conta e trocar a senha: pelo app.
 * No computador, a marca fica à esquerda e o formulário à direita.
 */
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { entrar, PrecisaCodigo } from '@/servidor/contas';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp, fonte, quebra, raio } from '@/tema/tokens';

const APP_WEB = 'https://nexxiva.com.br/aplicativos/web/cuidado-em-dia';
const LOGO_NEXXIVA = require('../../assets/marca/nexxiva-logo.png');

function PainelDaMarca() {
  const c = useCores();
  return (
    <View
      style={{ flex: 1, padding: esp[6] + 16, justifyContent: 'space-between', backgroundColor: c.lateral, backgroundImage: `radial-gradient(circle at 20% 15%, ${c.destaque}55, transparent 45%), radial-gradient(circle at 85% 80%, ${c.marca2}55, transparent 45%)` } as object}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
        <View style={{ width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundImage: `linear-gradient(135deg, ${c.destaque}, ${c.marca2} 60%, ${c.marca3})` } as object}>
          <Text style={{ color: '#FFFFFF', fontFamily: fonte.titulo, fontSize: 18 }}>C</Text>
        </View>
        <View>
          <Text style={{ color: '#FFFFFF', fontFamily: fonte.titulo, fontSize: 18 }}>Cuidado Origem</Text>
          <Text style={{ color: c.lateralTexto, fontFamily: fonte.texto, fontSize: 13 }}>Clínica</Text>
        </View>
      </View>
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

export default function TelaDeEntrada() {
  const c = useCores();
  const { width } = useWindowDimensions();
  const { sessao, aviso } = useSessao();
  const [cpf, setCpf] = useState('');
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const [pedeCodigo, setPedeCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  if (sessao) return <Redirect href="/" />;

  const pronto = cpf.replace(/\D/g, '').length === 11 && senha.length > 0 && (pedeCodigo === null || codigo.length === 6);

  async function enviar() {
    if (!pronto) return;
    setErro(null);
    setOcupado(true);
    try {
      await entrar(cpf, senha, pedeCodigo !== null ? codigo : '');
      router.replace('/');
    } catch (e) {
      if (e instanceof PrecisaCodigo) {
        setPedeCodigo(e.message);
        setCodigo('');
      } else {
        setErro(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setOcupado(false);
    }
  }

  const formulario = (
    <View style={{ width: '100%', maxWidth: 400, gap: esp[5] }}>
      <View style={{ gap: esp[2] }}>
        <Titulo>Entrar no painel</Titulo>
        <Texto suave>Use o CPF e a senha da sua conta do Cuidado em Dia.</Texto>
      </View>
      {aviso ? <Faixa tom="atencao" texto={aviso} /> : null}
      <View style={{ gap: esp[4] }}>
        <Campo rotulo="CPF" mascara="cpf" placeholder="000.000.000-00" value={cpf} onChangeText={setCpf} autoComplete="username" editable={pedeCodigo === null} />
        <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" editable={pedeCodigo === null} onSubmitEditing={() => void enviar()} />
        {pedeCodigo !== null ? (
          <>
            <Faixa tom="info" texto={pedeCodigo} />
            <Campo rotulo="Código do e-mail" mascara="numero" placeholder="6 dígitos" maxLength={6} value={codigo} onChangeText={setCodigo} autoComplete="one-time-code" onSubmitEditing={() => void enviar()} />
          </>
        ) : null}
        {erro ? <Faixa tom="perigo" texto={erro} /> : null}
        <Botao titulo="Entrar" largo ocupado={ocupado} desabilitado={!pronto} onPress={() => void enviar()} />
        {pedeCodigo !== null ? (
          <Botao
            titulo="Voltar"
            variante="discreto"
            largo
            onPress={() => {
              setPedeCodigo(null);
              setCodigo('');
            }}
          />
        ) : null}
      </View>
      <View style={{ gap: esp[1], borderTopWidth: 1, borderTopColor: c.borda, paddingTop: esp[4] }}>
        <Texto suave>Ainda não tem conta, ou esqueceu a senha? Use o Cuidado em Dia (no celular ou na web) e depois volte aqui.</Texto>
        <Text accessibilityRole="link" onPress={() => void Linking.openURL(APP_WEB)} style={{ color: c.destaque, fontFamily: fonte.textoForte, fontSize: 14 }}>
          Abrir o Cuidado em Dia na web
        </Text>
      </View>
    </View>
  );

  if (width < quebra.tablet) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ padding: esp[5], alignItems: 'center', paddingTop: esp[6] + 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 400, backgroundColor: c.superficie, borderRadius: raio.g, borderWidth: 1, borderColor: c.borda, padding: esp[5] }}>{formulario}</View>
      </ScrollView>
    );
  }
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <PainelDaMarca />
      <ScrollView style={{ flex: 1, backgroundColor: c.fundo }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: esp[6] }} keyboardShouldPersistTaps="handled">
        {formulario}
      </ScrollView>
    </View>
  );
}
