/**
 * perfil.tsx — Perfil: a própria pessoa altera os dados cadastrais (nome,
 * celular e endereço), o e-mail e a senha. Abre ao clicar no nome, no canto
 * superior direito. É a mesma conta do app Cuidado em Dia: o que muda aqui
 * vale lá também. O CPF não muda.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { CamposEndereco, CampoTelefone } from '@/componentes/paciente/aba-contatos';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { aplicarMascara, Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { problemasNaConta, semProblemas, type DadosConta, type Problemas } from '@/regras/cadastros/pessoas';
import { SenhaTrocadaSemEntrar, trocarEmail, trocarSenha } from '@/servidor/contas';
import { buscarMeusDados, salvarMeusDados } from '@/servidor/perfil';
import { useSessao } from '@/sessao/sessao';
import { esp } from '@/tema/tokens';

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

function DadosCadastrais({ iniciais }: { iniciais: DadosConta }) {
  const avisar = useAvisos();
  const { mudarNome } = useSessao();
  const [dados, setDados] = useState(iniciais);
  const [problemas, setProblemas] = useState<Problemas>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const mudar = (p: Partial<DadosConta>) => setDados((d) => ({ ...d, ...p }));

  async function salvar() {
    setErro(null);
    const p = problemasNaConta(dados, null);
    setProblemas(p);
    if (!semProblemas(p)) {
      setErro('Confira os campos marcados.');
      return;
    }
    setOcupado(true);
    try {
      mudarNome(await salvarMeusDados(dados));
      avisar('Dados salvos.');
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao titulo="Dados cadastrais" gap={esp[4]}>
      <Campo rotulo="Nome completo" value={dados.nome} onChangeText={(nome) => mudar({ nome })} autoComplete="name" autoCapitalize="words" maxLength={80} erro={problemas.nome} />
      <Campo rotulo="CPF" value={aplicarMascara(dados.cpf, 'cpf')} editable={false} ajuda="O CPF é o seu login e não pode ser alterado." erro={problemas.cpf} />
      <CampoTelefone rotulo="Celular com DDD" valor={dados.telefone} aoMudar={(telefone) => mudar({ telefone })} erro={problemas.telefone} />
      <CamposEndereco titulo="Endereço" valor={dados.endereco} aoMudar={(endereco) => mudar({ endereco })} erro={problemas.endereco} />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Botao titulo="Salvar" icone="ok" ocupado={ocupado} onPress={() => void salvar()} />
    </Cartao>
  );
}

function TrocarEmail({ inicial }: { inicial: string }) {
  const avisar = useAvisos();
  const [atual, setAtual] = useState(inicial);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pronto = !!email.trim() && !!senha;

  async function trocar() {
    if (!pronto || ocupado) return;
    setErro(null);
    setOcupado(true);
    try {
      setAtual(await trocarEmail(email, senha));
      setEmail('');
      setSenha('');
      avisar('E-mail trocado.');
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao titulo="E-mail" gap={esp[4]}>
      <View style={{ gap: esp[1] }}>
        <Texto>
          E-mail atual: <Texto peso="forte">{atual}</Texto>
        </Texto>
        <Texto suave>É para ele que enviamos os códigos de segurança e do &quot;Esqueci a senha&quot;. Confira bem o endereço novo antes de trocar.</Texto>
      </View>
      <Campo rotulo="Novo e-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" maxLength={120} />
      <Campo rotulo="Sua senha atual" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" onSubmitEditing={() => void trocar()} />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Botao titulo="Trocar o e-mail" variante="secundario" icone="convite" ocupado={ocupado} desabilitado={!pronto} onPress={() => void trocar()} />
    </Cartao>
  );
}

function TrocarSenha() {
  const avisar = useAvisos();
  const { sair } = useSessao();
  const [atual, setAtual] = useState('');
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const curta = !!senha && senha.length < 6;
  const diferentes = !!repetir && senha !== repetir;
  const pronto = !!atual && senha.length >= 6 && senha === repetir;

  async function trocar() {
    if (!pronto || ocupado) return;
    setErro(null);
    setOcupado(true);
    try {
      await trocarSenha(atual, senha);
      setAtual('');
      setSenha('');
      setRepetir('');
      avisar('Senha trocada.');
    } catch (e) {
      // A senha mudou, mas o login daqui não vale mais: a tela Entrar explica.
      if (e instanceof SenhaTrocadaSemEntrar) {
        await sair(e.message);
        return;
      }
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao titulo="Senha" gap={esp[4]}>
      <Texto suave>A senha é a mesma do app Cuidado em Dia: trocando aqui, muda lá também.</Texto>
      <Campo rotulo="Senha atual" value={atual} onChangeText={setAtual} secureTextEntry autoComplete="current-password" />
      <Campo
        rotulo="Nova senha"
        value={senha}
        onChangeText={setSenha}
        secureTextEntry
        autoComplete="new-password"
        maxLength={72}
        ajuda="Pelo menos 6 letras ou números."
        erro={curta ? 'A senha precisa ter pelo menos 6 letras ou números.' : null}
      />
      <Campo
        rotulo="Repita a nova senha"
        value={repetir}
        onChangeText={setRepetir}
        secureTextEntry
        autoComplete="new-password"
        maxLength={72}
        erro={diferentes ? 'As duas senhas não são iguais.' : null}
        onSubmitEditing={() => void trocar()}
      />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Botao titulo="Trocar a senha" variante="secundario" ocupado={ocupado} desabilitado={!pronto} onPress={() => void trocar()} />
    </Cartao>
  );
}

export default function TelaDePerfil() {
  // undefined = carregando; null = conta antiga, sem dados cadastrais.
  const [dados, setDados] = useState<DadosConta | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    buscarMeusDados().then(
      (d) => vivo && setDados(d),
      (e: unknown) => vivo && setErro(mensagemDe(e))
    );
    return () => {
      vivo = false;
    };
  }, [tentativa]);

  return (
    <Pagina titulo="Perfil" subtitulo="Seus dados na conta do Cuidado em Dia. Valem para o painel e para o app." estreita>
      {erro ? (
        <Faixa tom="perigo" texto={erro}>
          <Botao
            titulo="Tentar de novo"
            variante="secundario"
            pequeno
            onPress={() => {
              setErro(null);
              setTentativa((n) => n + 1);
            }}
          />
        </Faixa>
      ) : dados === undefined ? (
        <Esqueleto linhas={6} />
      ) : dados === null ? (
        <Faixa tom="atencao" texto="Esta conta foi criada antes do login por CPF e não tem dados cadastrais. Fale com o Suporte Nexxiva (contato@nexxiva.com.br)." />
      ) : (
        <>
          <DadosCadastrais iniciais={dados} />
          <TrocarEmail inicial={dados.email} />
          <TrocarSenha />
        </>
      )}
    </Pagina>
  );
}
