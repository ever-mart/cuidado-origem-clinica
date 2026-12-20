/**
 * cadastro-de-membro.tsx — Equipe → "Adicionar membro" (pedidos de 09/12 e
 * 16/12/2026). Profissional: é só cadastro; o convite sai quando o responsável
 * técnico põe a pessoa na equipe de um paciente (Pacientes → Equipe).
 *
 * Cuidador (só a função cuidador; decisões de 20/12/2026): sem convite. Ele já
 * entra na clínica no cadastro, e quem cuida de quem é a tela Escalas. No fim
 * do cadastro sai a mensagem de acesso: conta criada agora → link de primeiro
 * acesso (vale 24 horas; a pessoa cria a senha dela); conta de antes → entra
 * com a senha que já usa.
 *
 * Começa pelo CPF:
 *  - já é da clínica → mostra quem é e abre o cadastro dela;
 *  - já cadastrado aguardando paciente, ou com convite em aberto → avisa;
 *  - já tem conta no Cuidado em Dia → mostra o primeiro nome e o e-mail
 *    mascarados (os dados pessoais e a senha são da pessoa) → função → cadastra;
 *  - não tem conta → o administrativo preenche todos os dados e a senha
 *    inicial → a conta é criada e a pessoa fica cadastrada na equipe. Os dados
 *    de acesso (com uma nova senha inicial) aparecem quando o técnico põe a
 *    pessoa na equipe de um paciente (pedido de 20/12/2026). A pessoa troca a
 *    senha no 1º acesso.
 */
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { cpfValido } from '@/componentes/cpf-do-familiar';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Icone } from '@/componentes/ui/icone';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { CamposEndereco } from '@/componentes/paciente/aba-contatos';
import { linkWhatsApp, mascararTelefone, type Endereco, type Telefone } from '@/regras/campos/mascaras';
import {
  cadastrarNaEquipe,
  gerarSenhaInicial,
  linkDePrimeiroAcesso,
  pessoaNaClinica,
  type FuncaoNaClinica,
  type LinkDePrimeiroAcesso,
  type PessoaPeloCpf,
} from '@/servidor/contas';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export type Escolha = 'cuidador' | 'profissional' | 'ambos';
export const FUNCOES: Record<Escolha, FuncaoNaClinica[]> = { profissional: ['profissional'], cuidador: ['cuidador'], ambos: ['profissional', 'cuidador'] };

/** Função, vínculo e conselho (iguais no convite, no cadastro novo e na ficha do membro). */
export function CamposDaFuncao(props: {
  escolha: Escolha;
  aoEscolher: (e: Escolha) => void;
  vinculo: 'clt' | 'pj';
  aoVinculo: (v: 'clt' | 'pj') => void;
  sigla: string;
  uf: string;
  numero: string;
  aoConselho: (c: { sigla: string; uf: string; numero: string }) => void;
}) {
  const profissional = props.escolha !== 'cuidador';
  return (
    <View style={{ gap: esp[3] }}>
      <Titulo nivel={3}>Função na clínica</Titulo>
      <Filtros
        opcoes={[
          { rotulo: 'Cuidador', valor: 'cuidador' as const },
          { rotulo: 'Profissional (Responsável)', valor: 'profissional' as const },
          { rotulo: 'As duas', valor: 'ambos' as const },
        ]}
        valor={props.escolha}
        aoEscolher={props.aoEscolher}
      />
      <Texto suave pequeno>
        Profissional entra na equipe do paciente como Responsável (Corresponsável no app): monta o plano de cuidados e registra. Cuidador registra os cuidados e os plantões.
      </Texto>
      <Texto peso="forte">Vínculo de trabalho</Texto>
      <Filtros opcoes={[{ rotulo: 'CLT', valor: 'clt' as const }, { rotulo: 'PJ', valor: 'pj' as const }]} valor={props.vinculo} aoEscolher={props.aoVinculo} />
      {profissional ? (
        <View style={{ gap: esp[3], minWidth: 0 }}>
          <View style={{ flexDirection: 'row', gap: esp[3], minWidth: 0 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Campo rotulo="Conselho" value={props.sigla} onChangeText={(v) => props.aoConselho({ sigla: v.toUpperCase(), uf: props.uf, numero: props.numero })} ajuda="Ex.: COREN, CRM" />
          </View>
          <View style={{ width: 80, minWidth: 0 }}>
            <Campo
              rotulo="UF"
              value={props.uf}
              onChangeText={(v) => props.aoConselho({ sigla: props.sigla, uf: v.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2), numero: props.numero })}
            />
          </View>
          </View>
          <View style={{ minWidth: 0 }}>
            <Campo rotulo="Nº do registro" value={props.numero} onChangeText={(v) => props.aoConselho({ sigla: props.sigla, uf: props.uf, numero: v })} ajuda="Opcional" />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Os dados de acesso (link, usuário e senha inicial), com "Enviar por e-mail",
 * "Enviar pelo WhatsApp" (celular da pessoa, em wa.me) e "Copiar".
 * momento: 'cadastro' = acabou de ser cadastrada (o convite sai depois);
 * 'convite' = acabou de receber o convite ao entrar na equipe de um paciente;
 * 'membro' = já era da clínica e entrou na equipe de mais um paciente.
 * 'cuidador' = cuidador da clínica (sem convite): com `link`, o link de
 * primeiro acesso (24 horas) no lugar da senha; sem link, a senha de sempre.
 * Sem senha (conta própria ou 1º acesso já feito): entra com a senha de sempre.
 */
export function DadosDeAcesso({
  nome,
  email,
  cpf,
  senha,
  nomeDaClinica,
  telefone = null,
  momento = 'cadastro',
  link = null,
}: {
  nome: string;
  email: string | null;
  cpf: string | null;
  senha: string | null;
  nomeDaClinica: string;
  telefone?: Telefone | null;
  momento?: 'cadastro' | 'convite' | 'membro' | 'cuidador';
  link?: { url: string; expiraEm: Date } | null;
}) {
  const avisar = useAvisos();
  const enderecoDoPainel =
    Platform.OS === 'web' && typeof globalThis.location !== 'undefined' ? `${globalThis.location.origin}/aplicativos/web/clinica/` : 'https://nexxiva.com.br/aplicativos/web/clinica/';
  const digitos = (cpf ?? '').replace(/\D/g, '');
  const usuario = digitos.length === 11 ? `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}` : cpf || 'o seu CPF';
  const validade = link ? `${link.expiraEm.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${link.expiraEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
  const linhaDaSenha = link
    ? `Crie a sua senha por este link (vale até ${validade}): ${link.url}`
    : senha
      ? `Senha inicial: ${senha}`
      : 'Senha: a que você já usa no Cuidado em Dia';
  const fim =
    momento === 'membro'
      ? 'Você entrou na equipe de mais um paciente da clínica. Abra o app Cuidado em Dia para ver.'
      : momento === 'convite'
        ? `${senha ? 'No primeiro acesso, o painel e o app pedem uma senha nova. ' : ''}O convite da clínica já está esperando por você: aceite no app Cuidado em Dia ou no painel.`
        : 'No primeiro acesso, o painel e o app pedem uma senha nova. O convite da clínica chega quando você entrar na equipe de um paciente.';
  const textoCuidador =
    `Olá, ${nome.trim().split(' ')[0]}!

A ${nomeDaClinica} cadastrou você como cuidador(a) no app Cuidado em Dia.

` +
    `${linhaDaSenha}
Usuário: ${usuario}

` +
    `Depois, abra o app Cuidado em Dia no celular e entre com o seu CPF e a senha${link ? ' que você criou' : ''}. Você vê cada paciente durante os seus turnos na escala da clínica.`;
  const texto = momento === 'cuidador' ? textoCuidador :
    `Olá, ${nome.trim().split(' ')[0]}!

Seu acesso ao Cuidado Origem - Clínica (${nomeDaClinica}):

` +
    `Acesse: ${enderecoDoPainel}
Usuário: ${usuario}
${linhaDaSenha}

` +
    fim;
  const destino = (email ?? '').trim();
  const mailto = `mailto:${encodeURIComponent(destino)}?subject=${encodeURIComponent(`Seu acesso ao Cuidado Origem - ${nomeDaClinica}`)}&body=${encodeURIComponent(texto)}`;
  const celular = telefone && telefone.numero.replace(/\D/g, '').length >= 10 ? telefone : null;
  return (
    <>
      <Cartao gap={esp[2]}>
        <Texto peso="forte">Dados de acesso</Texto>
        {momento === 'cuidador' ? null : <Texto>Link: {enderecoDoPainel}</Texto>}
        <Texto>Usuário: {usuario}</Texto>
        <Texto>{linhaDaSenha}</Texto>
        {celular ? <Texto>Celular: {mascararTelefone(celular.numero, celular.ddi)}</Texto> : null}
      </Cartao>
      <Botao
        titulo="Enviar por e-mail"
        icone="convite"
        largo
        desabilitado={!destino}
        onPress={() => {
          if (Platform.OS === 'web') globalThis.location.href = mailto;
        }}
      />
      <Botao
        titulo="Enviar pelo WhatsApp"
        icone="whatsapp"
        variante="secundario"
        largo
        desabilitado={!celular}
        onPress={() => {
          if (celular) void Linking.openURL(linkWhatsApp(celular, texto));
        }}
      />
      <Botao
        titulo="Copiar os dados de acesso"
        variante="secundario"
        largo
        onPress={() =>
          void globalThis.navigator?.clipboard?.writeText(texto).then(
            () => avisar('Dados de acesso copiados. Cole numa mensagem para a pessoa.'),
            () => avisar('Não foi possível copiar. Selecione e copie os dados acima.', 'erro')
          )
        }
      />
      <Texto suave pequeno>
        {destino ? `"Enviar por e-mail" abre o seu programa de e-mail com a mensagem pronta para ${destino}. ` : 'Sem e-mail no cadastro. '}
        {celular ? '"Enviar pelo WhatsApp" abre o WhatsApp com a mensagem pronta para o celular da pessoa. ' : 'Sem celular no cadastro: use o e-mail ou copie os dados. '}
        {senha ? 'A senha inicial só aparece agora: depois de fechar, não dá para ver de novo.' : ''}
        {link ? 'Se o link vencer, gere outro na ficha da pessoa (Equipe → clicar na pessoa).' : ''}
      </Texto>
    </>
  );
}

export const escolhaDe = (m: { profissional: boolean; cuidador: boolean }): Escolha => (m.profissional && m.cuidador ? 'ambos' : m.profissional ? 'profissional' : 'cuidador');

export const ENDERECO_VAZIO: Endereco = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

/** Endereço preenchido o bastante para guardar (rua ou cidade); senão, nenhum. */
export const enderecoOuNulo = (e: Endereco): Endereco | null => (e.rua.trim() || e.cidade.trim() ? e : null);

type Passo = 'cpf' | 'conta' | 'novo' | 'pronto';

export function CadastroDeMembro({
  clinica,
  nomeDaClinica,
  aberta,
  aoFechar,
  aoMudar,
  aoAbrirMembro,
}: {
  clinica: string;
  nomeDaClinica: string;
  aberta: boolean;
  aoFechar: () => void;
  aoMudar: () => Promise<void>;
  aoAbrirMembro: (usuarioId: string) => void;
}) {
  const c = useCores();
  const avisar = useAvisos();
  const [passo, setPasso] = useState<Passo>('cpf');
  const [cpf, setCpf] = useState('');
  const [pessoa, setPessoa] = useState<PessoaPeloCpf | null>(null);
  /** Cuidador cadastrado: o link de primeiro acesso (conta nova) ou null (conta de antes). */
  const [acesso, setAcesso] = useState<{ link: LinkDePrimeiroAcesso | null; nome: string } | null>(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [celular, setCelular] = useState('');
  const [endereco, setEndereco] = useState<Endereco>(ENDERECO_VAZIO);
  const [senha, setSenha] = useState(gerarSenhaInicial);
  const [escolha, setEscolha] = useState<Escolha>('cuidador');
  const [vinculo, setVinculo] = useState<'clt' | 'pj'>('clt');
  const [conselho, setConselho] = useState({ sigla: 'COREN', uf: '', numero: '' });
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function fechar() {
    setPasso('cpf');
    setCpf('');
    setPessoa(null);
    setNome('');
    setEmail('');
    setCelular('');
    setEndereco(ENDERECO_VAZIO);
    setSenha(gerarSenhaInicial());
    setEscolha('cuidador');
    setAcesso(null);
    setErro(null);
    aoFechar();
  }

  async function executar(f: () => Promise<void>) {
    setErro(null);
    setOcupado(true);
    try {
      await f();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const conselhoFinal = escolha !== 'cuidador' && conselho.numero.trim() ? { sigla: conselho.sigla.trim(), uf: conselho.uf.trim(), numero: conselho.numero.trim() } : null;
  const ocupadoNaClinica = (p: PessoaPeloCpf | null) => !!p && !(p.existe && p.membro) && (p.cadastrado || p.conviteAberto);

  const consultar = () =>
    executar(async () => {
      const r = await pessoaNaClinica(clinica, cpf);
      setPessoa(r);
      setPasso(r.existe && r.membro ? 'cpf' : ocupadoNaClinica(r) ? 'cpf' : r.existe ? 'conta' : 'novo');
    });

  const soCuidador = escolha === 'cuidador';

  const comConta = () =>
    executar(async () => {
      await cadastrarNaEquipe(clinica, { cpf, nome: '', email: '', celular: '', endereco: null, funcoes: FUNCOES[escolha], vinculo, conselho: conselhoFinal }, '');
      await aoMudar();
      if (soCuidador) {
        // Já é da clínica: a mensagem diz para entrar com a senha de sempre.
        setAcesso({ link: null, nome: pessoa?.existe ? pessoa.nome : '' });
        setPasso('pronto');
        return;
      }
      avisar('Cadastrado na equipe. O convite sai quando o responsável técnico puser a pessoa na equipe de um paciente.');
      fechar();
    });

  const cadastrar = () =>
    executar(async () => {
      const r = await cadastrarNaEquipe(
        clinica,
        { cpf, nome: nome.trim(), email: email.trim(), celular, endereco: enderecoOuNulo(endereco), funcoes: FUNCOES[escolha], vinculo, conselho: conselhoFinal },
        senha
      );
      await aoMudar();
      if (soCuidador && r.usuarioId) {
        // A conta foi criada agora: o link de primeiro acesso no lugar da senha.
        try {
          setAcesso({ link: await linkDePrimeiroAcesso(clinica, r.usuarioId), nome: nome.trim() });
        } catch (e) {
          setAcesso(null);
          avisar(`Cadastro feito, mas o link de primeiro acesso não saiu: ${e instanceof Error ? e.message : String(e)} Gere o link na ficha da pessoa.`, 'erro');
        }
      }
      setPasso('pronto');
    });

  const prontoNovo =
    nome.trim().length >= 3 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && celular.replace(/\D/g, '').length >= 10 && senha.length >= 8 && /\d/.test(senha) && /[A-Za-z]/.test(senha);

  const rodape =
    passo === 'pronto' ? (
      <Botao titulo="Concluir" onPress={fechar} />
    ) : passo === 'cpf' ? (
      <>
        <Botao titulo="Cancelar" variante="secundario" onPress={fechar} />
        <Botao titulo="Continuar" ocupado={ocupado} desabilitado={!cpfValido(cpf)} onPress={() => void consultar()} />
      </>
    ) : (
      <>
        <Botao titulo="Voltar" variante="secundario" onPress={() => setPasso('cpf')} />
        {passo === 'conta' ? (
          <Botao titulo="Cadastrar na equipe" icone="ok" ocupado={ocupado} onPress={() => void comConta()} />
        ) : (
          <Botao titulo="Cadastrar" icone="ok" ocupado={ocupado} desabilitado={!prontoNovo} onPress={() => void cadastrar()} />
        )}
      </>
    );

  return (
    <Gaveta aberta={aberta} titulo="Adicionar membro" subtitulo={passo === 'cpf' ? 'Comece pelo CPF' : passo === 'pronto' ? 'Cadastro feito' : `CPF ${cpf}`} aoFechar={fechar} rodape={rodape}>
      {passo === 'cpf' ? (
        <>
          <Texto suave>Digite o CPF da pessoa. O painel confere se ela já tem conta no Cuidado em Dia.</Texto>
          <Campo
            rotulo="CPF"
            mascara="cpf"
            placeholder="000.000.000-00"
            value={cpf}
            onChangeText={(v) => {
              setCpf(v);
              setPessoa(null);
            }}
            erro={cpf.replace(/\D/g, '').length === 11 && !cpfValido(cpf) ? 'CPF inválido. Confira os números.' : null}
            onSubmitEditing={() => cpfValido(cpf) && void consultar()}
          />
          {pessoa?.existe && pessoa.membro ? (
            <Faixa tom="info" texto={`${pessoa.nome} já faz parte da clínica.`}>
              <Botao
                titulo="Abrir o cadastro"
                variante="secundario"
                pequeno
                onPress={() => {
                  const id = pessoa.usuarioId;
                  fechar();
                  aoAbrirMembro(id);
                }}
              />
            </Faixa>
          ) : pessoa && pessoa.cadastrado ? (
            <Faixa tom="info" texto="Este CPF já está cadastrado na equipe, aguardando paciente. Veja em Equipe → Cadastrados." />
          ) : pessoa && pessoa.conviteAberto ? (
            <Faixa tom="info" texto="Este CPF já tem um convite da clínica em aberto. Veja em Equipe → Convites enviados." />
          ) : null}
        </>
      ) : null}

      {passo === 'conta' && pessoa?.existe && !pessoa.membro ? (
        <>
          <Cartao gap={esp[2]}>
            <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'center' }}>
              <Icone nome="ok" cor={c.sucesso} />
              <Texto peso="forte">Já tem conta no Cuidado em Dia: {pessoa.nome}</Texto>
            </View>
            {pessoa.email ? <Texto suave>E-mail: {pessoa.email}</Texto> : null}
            <Texto suave pequeno>
              Os dados pessoais (nome, e-mail, celular, endereço) e a senha são da pessoa: só ela muda, no app.
            </Texto>
          </Cartao>
          <CamposDaFuncao escolha={escolha} aoEscolher={setEscolha} vinculo={vinculo} aoVinculo={setVinculo} sigla={conselho.sigla} uf={conselho.uf} numero={conselho.numero} aoConselho={setConselho} />
          <Texto suave pequeno>
            {soCuidador
              ? 'Cuidador não recebe convite: entra na clínica agora. Quem cuida de quem é a tela Escalas, e o cuidador vê cada paciente só durante o turno dele na escala.'
              : 'Nenhum convite sai agora. A pessoa recebe o convite quando o responsável técnico puser ela na equipe de um paciente.'}
          </Texto>
        </>
      ) : null}

      {passo === 'novo' ? (
        <>
          <Faixa
            tom="info"
            texto={
              soCuidador
                ? 'Este CPF ainda não tem conta. Preencha os dados: a conta é criada agora e o cuidador já entra na clínica (sem convite). No fim sai a mensagem com o link para ele criar a senha (vale 24 horas).'
                : 'Este CPF ainda não tem conta. Preencha os dados: a conta é criada agora. Nenhum convite sai agora: o convite e a senha inicial saem quando a pessoa entrar na equipe de um paciente.'
            }
          />
          <Titulo nivel={3}>Dados da pessoa</Titulo>
          <Campo rotulo="Nome completo" value={nome} onChangeText={setNome} autoComplete="name" />
          <Campo rotulo="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" ajuda="Para onde vão os dados de acesso e os códigos de segurança." />
          <Campo rotulo="Celular com DDD" value={celular} onChangeText={(v) => setCelular(v.replace(/[^\d() -]/g, '').slice(0, 16))} keyboardType="phone-pad" placeholder="(11) 91234-5678" />
          <CamposEndereco titulo="Endereço (opcional)" valor={endereco} aoMudar={setEndereco} />
          <CamposDaFuncao escolha={escolha} aoEscolher={setEscolha} vinculo={vinculo} aoVinculo={setVinculo} sigla={conselho.sigla} uf={conselho.uf} numero={conselho.numero} aoConselho={setConselho} />
        </>
      ) : null}

      {passo === 'pronto' && acesso ? (
        <>
          <Faixa tom="sucesso" texto={`${acesso.nome || 'O cuidador'} já faz parte da clínica. Agora é só pôr na escala (menu Escalas).`} />
          <DadosDeAcesso
            nome={acesso.link?.nome || acesso.nome}
            email={acesso.link?.email ?? null}
            cpf={acesso.link?.cpf ?? cpf}
            senha={null}
            nomeDaClinica={nomeDaClinica}
            telefone={acesso.link?.telefone ?? null}
            momento="cuidador"
            link={acesso.link ? { url: acesso.link.url, expiraEm: acesso.link.expiraEm } : null}
          />
        </>
      ) : passo === 'pronto' ? (
        <>
          <Faixa tom="sucesso" texto={`${nome.trim()} foi cadastrado(a) na equipe.`} />
          {soCuidador ? (
            <Texto suave>O cuidador já faz parte da clínica. Gere o link de primeiro acesso na ficha dele (Equipe → clicar na pessoa) e ponha-o na escala (menu Escalas).</Texto>
          ) : (
            <Texto suave>
              Os dados de acesso (usuário e senha inicial) aparecem para o responsável técnico quando ele puser a pessoa na equipe de um paciente (Pacientes → Equipe →
              Adicionar). Nessa hora sai o convite, com &quot;Enviar por e-mail&quot; e &quot;Enviar pelo WhatsApp&quot;.
            </Texto>
          )}
        </>
      ) : null}

      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Gaveta>
  );
}
