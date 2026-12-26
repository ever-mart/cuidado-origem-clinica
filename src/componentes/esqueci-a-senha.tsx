/**
 * esqueci-a-senha.tsx — "Esqueci a senha" na tela de entrada, igual ao app
 * Cuidado em Dia (src/app/esqueci-senha.tsx de lá).
 *
 * Passo 1: a pessoa digita o CPF; o servidor manda um código para o e-mail da
 *          conta (sem dizer se o CPF tem conta, por privacidade).
 * Passo 2: digita o código e a nova senha; a senha muda e o painel já abre.
 * Códigos errados contam nas 5 tentativas que bloqueiam o CPF por 1 hora.
 *
 * Fica dentro da tela de entrada (sem endereço próprio) para o CPF não ir para
 * o endereço nem para o histórico do navegador.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { pedirCodigoDeSenha, redefinirSenha, SenhaTrocadaSemEntrar } from '@/servidor/contas';
import { esp } from '@/tema/tokens';

export function EsqueciASenha(props: {
  cpfInicial: string;
  /** Volta para a entrada; `senhaTrocada` = o aviso, quando a senha mudou mas o painel não abriu. */
  aoVoltar: (cpf: string, senhaTrocada?: string) => void;
}) {
  const [cpf, setCpf] = useState(props.cpfInicial);
  const [passo, setPasso] = useState<'cpf' | 'codigo'>('cpf');
  const [codigo, setCodigo] = useState('');
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'enviar' | 'trocar' | null>(null);

  const cpfOk = cpf.replace(/\D/g, '').length === 11;
  const iguais = senha === repetir;
  const pronto = codigo.length >= 6 && senha.length >= 6 && senha.length <= 72 && iguais;

  async function enviar() {
    if (!cpfOk || ocupado) return;
    setErro(null);
    setOcupado('enviar');
    try {
      await pedirCodigoDeSenha(cpf);
      setCodigo('');
      setPasso('codigo');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(null);
    }
  }

  async function trocar() {
    if (!pronto || ocupado) return;
    setErro(null);
    setOcupado('trocar');
    try {
      // Deu certo: a sessão nova faz a tela de entrada abrir o painel sozinha.
      await redefinirSenha(cpf, codigo, senha);
    } catch (e) {
      if (e instanceof SenhaTrocadaSemEntrar) {
        props.aoVoltar(cpf, e.message);
        return;
      }
      setErro(e instanceof Error ? e.message : String(e));
    }
    setOcupado(null);
  }

  return (
    <View style={{ width: '100%', maxWidth: 400, gap: esp[5] }}>
      <View style={{ gap: esp[2] }}>
        <Titulo>Esqueci a senha</Titulo>
        {passo === 'cpf' ? <Texto suave>Digite seu CPF. Vamos enviar um código para o e-mail da sua conta.</Texto> : null}
      </View>
      {passo === 'cpf' ? (
        <View style={{ gap: esp[4] }}>
          <Campo rotulo="CPF" mascara="cpf" placeholder="000.000.000-00" value={cpf} onChangeText={setCpf} autoComplete="username" onSubmitEditing={() => void enviar()} />
          {erro ? <Faixa tom="perigo" texto={erro} /> : null}
          <Botao titulo="Enviar código por e-mail" largo ocupado={ocupado === 'enviar'} desabilitado={!cpfOk} onPress={() => void enviar()} />
          <Botao titulo="Voltar" variante="discreto" largo desabilitado={ocupado !== null} onPress={() => props.aoVoltar(cpf)} />
        </View>
      ) : (
        <View style={{ gap: esp[4] }}>
          <Faixa
            tom="sucesso"
            texto="Se houver uma conta com este CPF, enviamos um código para o e-mail cadastrado. Ele pode levar um minuto para chegar; veja também a caixa de spam."
          />
          <Campo rotulo="Código do e-mail" mascara="numero" placeholder="Código que chegou por e-mail" maxLength={10} value={codigo} onChangeText={setCodigo} autoComplete="one-time-code" />
          <Campo rotulo="Nova senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" ajuda="Pelo menos 6 letras ou números. Vale também no app Cuidado em Dia." />
          <Campo
            rotulo="Repita a nova senha"
            value={repetir}
            onChangeText={setRepetir}
            secureTextEntry
            autoComplete="new-password"
            erro={repetir && !iguais ? 'As duas senhas não são iguais.' : null}
            onSubmitEditing={() => void trocar()}
          />
          {erro ? <Faixa tom="perigo" texto={erro} /> : null}
          <Botao titulo="Trocar a senha e entrar" largo ocupado={ocupado === 'trocar'} desabilitado={!pronto || ocupado !== null} onPress={() => void trocar()} />
          <Botao titulo="Enviar outro código" variante="secundario" largo ocupado={ocupado === 'enviar'} desabilitado={ocupado !== null} onPress={() => void enviar()} />
          <Botao titulo="Voltar" variante="discreto" largo desabilitado={ocupado !== null} onPress={() => props.aoVoltar(cpf)} />
        </View>
      )}
    </View>
  );
}
