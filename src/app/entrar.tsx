/**
 * entrar.tsx — login por CPF e senha (a mesma conta do app Cuidado em Dia).
 * Navegador novo para a conta: o servidor manda um código por e-mail, que a
 * pessoa digita aqui. O tamanho do código vem da configuração do Supabase
 * (Authentication > Email > Email OTP Length: 6 a 10), por isso o campo aceita
 * de 6 a 10 dígitos. Criar conta: em /criar-conta. Trocar a senha: pelo app.
 */
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { TelaDeAcesso } from '@/componentes/tela-de-acesso';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { entrar, MSG_SEM_ACESSO_PAINEL, PrecisaCodigo } from '@/servidor/contas';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp, fonte } from '@/tema/tokens';

const APP_WEB = 'https://nexxiva.com.br/aplicativos/web/cuidado-em-dia';

export default function TelaDeEntrada() {
  const c = useCores();
  const { sessao, aviso } = useSessao();
  const [cpf, setCpf] = useState('');
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const [pedeCodigo, setPedeCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  if (sessao) return <Redirect href="/" />;

  const pronto = cpf.replace(/\D/g, '').length === 11 && senha.length > 0 && (pedeCodigo === null || (codigo.length >= 6 && codigo.length <= 10));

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
      {aviso && aviso !== erro ? <Faixa tom="atencao" texto={aviso} /> : null}
      <View style={{ gap: esp[4] }}>
        <Campo rotulo="CPF" mascara="cpf" placeholder="000.000.000-00" value={cpf} onChangeText={setCpf} autoComplete="username" editable={pedeCodigo === null} />
        <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" editable={pedeCodigo === null} onSubmitEditing={() => void enviar()} />
        {pedeCodigo !== null ? (
          <>
            <Faixa tom="info" texto={pedeCodigo} />
            <Campo rotulo="Código do e-mail" mascara="numero" placeholder="Código que chegou por e-mail" maxLength={10} value={codigo} onChangeText={setCodigo} autoComplete="one-time-code" onSubmitEditing={() => void enviar()} />
          </>
        ) : null}
        {erro ? <Faixa tom={erro === MSG_SEM_ACESSO_PAINEL ? 'atencao' : 'perigo'} texto={erro} /> : null}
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
      <View style={{ gap: esp[3], borderTopWidth: 1, borderTopColor: c.borda, paddingTop: esp[4] }}>
        <View style={{ gap: esp[2] }}>
          <Texto suave>Ainda não tem conta? Crie aqui mesmo, com o seu CPF. É a mesma conta do Cuidado em Dia.</Texto>
          <Botao titulo="Criar conta" variante="secundario" largo onPress={() => router.push('/criar-conta')} />
        </View>
        <View style={{ gap: esp[1] }}>
          <Texto suave>Esqueceu a senha? Troque pelo Cuidado em Dia (no celular ou na web) e depois volte aqui.</Texto>
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(APP_WEB)} style={{ color: c.destaque, fontFamily: fonte.textoForte, fontSize: 14 }}>
            Abrir o Cuidado em Dia na web
          </Text>
        </View>
      </View>
    </View>
  );

  return <TelaDeAcesso>{formulario}</TelaDeAcesso>;
}
