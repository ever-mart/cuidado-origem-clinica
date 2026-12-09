/**
 * senha-inicial.tsx — "Crie a sua senha": no 1º acesso com a senha inicial
 * (cadastro feito pelo administrativo da clínica ou pelo Suporte Nexxiva), o
 * painel só mostra esta tela até a pessoa escolher uma senha dela. A mesma
 * senha vale no app Cuidado em Dia.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { LogoHorizontal } from '@/componentes/ui/marca';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { trocarSenhaInicial } from '@/servidor/contas';
import { esp } from '@/tema/tokens';

export function TelaSenhaInicial({ aoSair }: { aoSair: () => void }) {
  const [senha, setSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function salvar() {
    setErro(null);
    if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha)) return setErro('Use pelo menos 8 caracteres, com letras e números.');
    if (senha !== confirmar) return setErro('As duas senhas não são iguais.');
    setOcupado(true);
    try {
      await trocarSenhaInicial(senha);
      // A marca de senha inicial sai do login: o painel aparece sozinho.
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Pagina estreita>
      <View style={{ alignItems: 'center', paddingVertical: esp[4] }}>
        <LogoHorizontal largura={240} />
      </View>
      <Cartao gap={esp[4]}>
        <Titulo nivel={2}>Crie a sua senha</Titulo>
        <Texto suave>Você entrou com a senha inicial que recebeu da clínica. Para continuar, escolha uma senha só sua. Ela vale também no app Cuidado em Dia.</Texto>
        <Campo rotulo="Nova senha" secureTextEntry value={senha} onChangeText={setSenha} autoComplete="new-password" />
        <Campo rotulo="Repita a nova senha" secureTextEntry value={confirmar} onChangeText={setConfirmar} autoComplete="new-password" onSubmitEditing={() => void salvar()} />
        {erro ? <Faixa tom="perigo" texto={erro} /> : null}
        <Botao titulo="Salvar a senha e continuar" icone="ok" largo ocupado={ocupado} desabilitado={!senha || !confirmar} onPress={() => void salvar()} />
        <Botao titulo="Sair" variante="discreto" largo onPress={aoSair} />
      </Cartao>
    </Pagina>
  );
}
