/**
 * criar-conta.tsx — criar a conta direto no painel (a mesma conta do Cuidado
 * em Dia), sem precisar passar pelo app.
 *
 * Pede nome completo, CPF, e-mail, celular e senha, com as mesmas regras do
 * app (regras/cadastros/pessoas). O endereço fica para depois (é opcional e a
 * pessoa completa no Perfil do app). Depois de criar:
 * - com convite aberto (RT, ADM ou PR): já entra, e o Início mostra o convite
 *   com Aceitar e Recusar; aceitando, o painel abre com as funções do convite;
 * - sem convite: a conta fica criada, mas nenhuma função é liberada. A tela
 *   explica que é preciso receber um convite da Nexxiva (ou da clínica, no
 *   caso dos profissionais) e volta para Entrar.
 */
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TelaDeAcesso } from '@/componentes/tela-de-acesso';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { contaParaSalvar, DADOS_CONTA_VAZIOS, problemasNaConta, semProblemas, type DadosConta, type Problemas } from '@/regras/cadastros/pessoas';
import { DDI_PADRAO, mascararTelefone } from '@/regras/campos/mascaras';
import { ContaSemConvite, criarConta } from '@/servidor/contas';
import { useSessao } from '@/sessao/sessao';
import { esp } from '@/tema/tokens';

type Resultado = 'sem_convite' | 'entrar_de_novo';

export default function TelaCriarConta() {
  const { sessao } = useSessao();
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [celular, setCelular] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [problemas, setProblemas] = useState<Problemas>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  if (sessao) return <Redirect href="/" />;

  async function criar() {
    setErro(null);
    const dados: DadosConta = {
      ...DADOS_CONTA_VAZIOS,
      nome,
      cpf: cpf.replace(/\D/g, ''),
      email,
      telefone: { ddi: DDI_PADRAO, numero: celular.replace(/\D/g, ''), whatsapp: true },
    };
    const p = problemasNaConta(dados, { senha, confirmacao });
    setProblemas(p);
    if (!semProblemas(p)) {
      setErro('Confira os campos marcados.');
      return;
    }
    setOcupado(true);
    try {
      const limpo = contaParaSalvar(dados);
      const r = await criarConta({ ...limpo, cpf: dados.cpf, email: email.trim().toLowerCase(), senha });
      if (r === 'entrou') router.replace('/');
      else setResultado('entrar_de_novo');
    } catch (e) {
      if (e instanceof ContaSemConvite) setResultado('sem_convite');
      else setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  if (resultado) {
    return (
      <TelaDeAcesso>
        <View style={{ width: '100%', maxWidth: 400, gap: esp[5] }}>
          <View style={{ gap: esp[2] }}>
            <Titulo>Conta criada</Titulo>
            <Texto suave>Sua conta do Cuidado em Dia está pronta. Ela vale também para o app.</Texto>
          </View>
          {resultado === 'sem_convite' ? (
            <Faixa
              tom="atencao"
              texto="Você ainda não tem convite para o painel, por isso nenhuma função foi liberada. Para iniciar o uso do sistema, é preciso receber um convite da Nexxiva (responsável técnico e administrativo) ou da clínica (profissionais de saúde). Quando o convite chegar, entre com o seu CPF e senha: ele aparece logo na primeira tela."
            />
          ) : (
            <Faixa tom="info" texto="Agora entre com o seu CPF e a senha que você acabou de criar." />
          )}
          <Botao titulo="Ir para Entrar" largo onPress={() => router.replace('/entrar')} />
        </View>
      </TelaDeAcesso>
    );
  }

  return (
    <TelaDeAcesso>
      <View style={{ width: '100%', maxWidth: 400, gap: esp[5] }}>
        <View style={{ gap: esp[2] }}>
          <Titulo>Criar conta</Titulo>
          <Texto suave>É a mesma conta do app Cuidado em Dia. Se você recebeu um convite, ele aparece logo depois de criar.</Texto>
        </View>
        <View style={{ gap: esp[4] }}>
          <Campo rotulo="Nome completo" value={nome} onChangeText={setNome} autoComplete="name" autoCapitalize="words" erro={problemas.nome} />
          <Campo rotulo="CPF" mascara="cpf" placeholder="000.000.000-00" value={cpf} onChangeText={setCpf} autoComplete="username" erro={problemas.cpf} />
          <Campo
            rotulo="E-mail"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            erro={problemas.email}
            ajuda="Para onde vão os códigos de segurança."
          />
          <Campo
            rotulo="Celular com DDD"
            value={celular}
            onChangeText={(v) => setCelular(mascararTelefone(v))}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="(11) 91234-5678"
            erro={problemas.telefone}
          />
          <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" erro={problemas.senha} ajuda="Pelo menos 6 letras ou números." />
          <Campo rotulo="Confirme a senha" value={confirmacao} onChangeText={setConfirmacao} secureTextEntry autoComplete="new-password" onSubmitEditing={() => void criar()} />
          {erro ? <Faixa tom="perigo" texto={erro} /> : null}
          <Botao titulo="Criar conta" largo ocupado={ocupado} onPress={() => void criar()} />
          <Botao titulo="Já tenho conta" variante="discreto" largo onPress={() => router.replace('/entrar')} />
        </View>
      </View>
    </TelaDeAcesso>
  );
}
