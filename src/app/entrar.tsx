/**
 * entrar.tsx — login por CPF e senha (a mesma conta do app Cuidado em Dia).
 * Navegador novo para a conta: o servidor manda um código por e-mail, que a
 * pessoa digita aqui. Criar conta e trocar a senha: pelo app.
 */
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Linking, Text } from 'react-native';

import { Aviso, Botao, Campo, Cartao, Tela, Texto, Titulo } from '@/componentes/basicos';
import { useCores } from '@/componentes/tema';
import { entrar, PrecisaCodigo } from '@/servidor/contas';
import { useSessao } from '@/sessao/sessao';

const APP_WEB = 'https://nexxiva.com.br/aplicativos/web/cuidado-em-dia';

function formatarCpf(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
}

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

  async function enviar() {
    setErro(null);
    setOcupado(true);
    try {
      await entrar(cpf, senha, pedeCodigo !== null ? codigo.replace(/\D/g, '') : '');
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

  const prontoParaEnviar = cpf.replace(/\D/g, '').length === 11 && senha.length > 0 && (pedeCodigo === null || codigo.replace(/\D/g, '').length === 6);

  return (
    <Tela>
      <Titulo>Painel da clínica</Titulo>
      <Texto suave>Entre com o CPF e a senha da sua conta do Cuidado em Dia.</Texto>
      {aviso ? <Aviso tipo="pendente" texto={aviso} /> : null}
      <Cartao>
        <Campo rotulo="CPF" value={cpf} onChangeText={(v) => setCpf(formatarCpf(v))} keyboardType="number-pad" autoComplete="username" editable={pedeCodigo === null} />
        <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" editable={pedeCodigo === null} onSubmitEditing={() => prontoParaEnviar && void enviar()} />
        {pedeCodigo !== null ? (
          <>
            <Aviso tipo="pendente" texto={pedeCodigo} />
            <Campo
              rotulo="Código do e-mail (6 dígitos)"
              value={codigo}
              onChangeText={(v) => setCodigo(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              onSubmitEditing={() => prontoParaEnviar && void enviar()}
            />
          </>
        ) : null}
        {erro ? <Aviso tipo="erro" texto={erro} /> : null}
        <Botao titulo="Entrar" ocupado={ocupado} desabilitado={!prontoParaEnviar} onPress={() => void enviar()} />
        {pedeCodigo !== null ? (
          <Botao
            titulo="Voltar"
            secundario
            onPress={() => {
              setPedeCodigo(null);
              setCodigo('');
            }}
          />
        ) : null}
      </Cartao>
      <Texto suave>Ainda não tem conta, ou esqueceu a senha? Use o Cuidado em Dia (no celular ou na web) e depois volte aqui.</Texto>
      <Text accessibilityRole="link" onPress={() => void Linking.openURL(APP_WEB)} style={{ color: c.destaque, fontWeight: '600' }}>
        Abrir o Cuidado em Dia na web
      </Text>
    </Tela>
  );
}
