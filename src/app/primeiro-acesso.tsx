/**
 * primeiro-acesso.tsx — a página do link de primeiro acesso (decisões de
 * 20/12/2026; migração 20270207120000 do Cuidado em Dia).
 *
 * Em linguagem simples: quando a clínica cadastra um cuidador, manda um link
 * (por e-mail ou WhatsApp) que vale 7 dias. O convite de um familiar por e-mail
 * usa o mesmo link (migração 20270226120000). A pessoa abre o link aqui, cria
 * a senha dela e depois entra no app Cuidado em Dia com o CPF e essa senha.
 * Não precisa estar logada. O link só serve uma vez; vencido, a clínica gera
 * outro na ficha da pessoa.
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { TelaDeAcesso } from '@/componentes/tela-de-acesso';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { conferirLinkDePrimeiroAcesso, usarLinkDePrimeiroAcesso, type SituacaoDoLink } from '@/servidor/contas';
import { esp } from '@/tema/tokens';

export default function PrimeiroAcesso() {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const token = typeof c === 'string' ? c : '';
  const [link, setLink] = useState<SituacaoDoLink | null>(null);
  const [erroAoAbrir, setErroAoAbrir] = useState<string | null>(null);
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let vivo = true;
    if (!token) return;
    conferirLinkDePrimeiroAcesso(token).then(
      (r) => vivo && setLink(r),
      (e: unknown) => vivo && setErroAoAbrir(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [token]);

  const senhaOk = senha.length >= 6 && senha.length <= 72;
  const iguais = senha === repetir;

  async function criar() {
    if (!senhaOk || !iguais) return;
    setErro(null);
    setOcupado(true);
    try {
      await usarLinkDePrimeiroAcesso(token, senha);
      setPronto(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  let conteudo;
  if (!token || link?.situacao === 'invalido') {
    conteudo = <Faixa tom="perigo" texto="Este link não é válido. Confira se copiou o link inteiro, ou peça um novo à clínica." />;
  } else if (erroAoAbrir) {
    conteudo = <Faixa tom="perigo" texto={erroAoAbrir} />;
  } else if (!link) {
    conteudo = <Texto suave>Conferindo o link…</Texto>;
  } else if (pronto || link.situacao === 'usado') {
    conteudo = (
      <View style={{ gap: esp[3] }}>
        <Faixa
          tom={pronto ? 'sucesso' : 'info'}
          texto={pronto ? 'Pronto! A sua senha foi criada.' : 'Este link já foi usado: a senha já foi criada.'}
        />
        <Texto>Abra o app Cuidado em Dia no celular e entre com o seu CPF e a senha que você criou. Se a clínica convidou você para acompanhar alguém, o convite aparece no app para aceitar.</Texto>
        <Texto suave>Esqueceu a senha? No app, toque em &quot;Esqueci a senha&quot;.</Texto>
      </View>
    );
  } else if (link.situacao === 'vencido') {
    conteudo = <Faixa tom="atencao" texto="Este link venceu (vale 7 dias). Peça um novo à clínica." />;
  } else if (link.situacao === 'valido') {
    conteudo = (
      <View style={{ gap: esp[4] }}>
        <Texto>
          {link.nome ? `Olá, ${link.nome}! ` : ''}
          {link.clinica ? `A ${link.clinica} cadastrou você no Cuidado em Dia. ` : ''}Crie a sua senha para entrar no app.
        </Texto>
        <Campo rotulo="Senha nova" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" ajuda="De 6 a 72 letras ou números." />
        <Campo
          rotulo="Repita a senha"
          value={repetir}
          onChangeText={setRepetir}
          secureTextEntry
          autoComplete="new-password"
          erro={repetir && !iguais ? 'As duas senhas não são iguais.' : null}
          onSubmitEditing={() => void criar()}
        />
        {erro ? <Faixa tom="perigo" texto={erro} /> : null}
        <Botao titulo="Criar a senha" largo ocupado={ocupado} desabilitado={!senhaOk || !iguais} onPress={() => void criar()} />
      </View>
    );
  } else {
    conteudo = <Faixa tom="perigo" texto="Este link não é válido. Peça um novo à clínica." />;
  }

  return (
    <TelaDeAcesso>
      <View style={{ width: '100%', maxWidth: 400, gap: esp[5] }}>
        <Titulo>Primeiro acesso</Titulo>
        {conteudo}
      </View>
    </TelaDeAcesso>
  );
}
