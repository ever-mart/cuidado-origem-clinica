/**
 * entrar.tsx — login por CPF e senha (a mesma conta do app Cuidado em Dia).
 * Navegador novo para a conta: o servidor manda um código por e-mail, que a
 * pessoa digita aqui. O tamanho do código vem da configuração do Supabase
 * (Authentication > Email > Email OTP Length: 6 a 10), por isso o campo aceita
 * de 6 a 10 dígitos. "Esqueci a senha" abre aqui mesmo
 * (componentes/esqueci-a-senha.tsx), como no app. Sem o botão "Criar conta"
 * (16/12/2026): a conta chega pronta, com senha inicial, criada pela Nexxiva
 * (técnico e administrativo, no Console) ou pela clínica (equipe).
 */
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { EsqueciASenha } from '@/componentes/esqueci-a-senha';
import { TelaDeAcesso } from '@/componentes/tela-de-acesso';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { entrar, MSG_SEM_ACESSO_PAINEL, PrecisaCodigo } from '@/servidor/contas';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export default function TelaDeEntrada() {
  const c = useCores();
  const { sessao, aviso } = useSessao();
  const [cpf, setCpf] = useState('');
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const [pedeCodigo, setPedeCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [esqueci, setEsqueci] = useState(false);
  /** Voltou do "Esqueci a senha" com a senha já trocada, mas sem entrar. */
  const [senhaTrocada, setSenhaTrocada] = useState<string | null>(null);

  if (sessao) return <Redirect href="/" />;

  const pronto = cpf.replace(/\D/g, '').length === 11 && senha.length > 0 && (pedeCodigo === null || (codigo.length >= 6 && codigo.length <= 10));

  async function enviar() {
    if (!pronto) return;
    setErro(null);
    setSenhaTrocada(null);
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

  if (esqueci) {
    return (
      <TelaDeAcesso>
        <EsqueciASenha
          cpfInicial={cpf}
          aoVoltar={(cpfDigitado, trocada) => {
            setCpf(cpfDigitado);
            setSenha('');
            setErro(null);
            setSenhaTrocada(trocada ?? null);
            setEsqueci(false);
          }}
        />
      </TelaDeAcesso>
    );
  }

  const formulario = (
    <View style={{ width: '100%', maxWidth: 400, gap: esp[5] }}>
      <View style={{ gap: esp[2] }}>
        <Titulo>Entrar no painel</Titulo>
        <Texto suave>Use o CPF e a senha da sua conta do Cuidado em Dia.</Texto>
      </View>
      {aviso && aviso !== erro ? <Faixa tom="atencao" texto={aviso} /> : null}
      {senhaTrocada ? <Faixa tom="sucesso" texto={senhaTrocada} /> : null}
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
        {pedeCodigo === null ? (
          <Botao titulo="Esqueci a senha" variante="discreto" largo desabilitado={ocupado} onPress={() => setEsqueci(true)} />
        ) : (
          <Botao
            titulo="Voltar"
            variante="discreto"
            largo
            onPress={() => {
              setPedeCodigo(null);
              setCodigo('');
            }}
          />
        )}
      </View>
      <View style={{ gap: esp[3], borderTopWidth: 1, borderTopColor: c.borda, paddingTop: esp[4] }}>
        <Texto suave>Ainda não tem acesso? A clínica (ou a Nexxiva, para os responsáveis) cria a sua conta e passa a senha inicial.</Texto>
      </View>
    </View>
  );

  return <TelaDeAcesso>{formulario}</TelaDeAcesso>;
}
