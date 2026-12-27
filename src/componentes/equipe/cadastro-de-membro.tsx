/**
 * cadastro-de-membro.tsx — Equipe → "Adicionar membro" (pedidos de 09/12 e
 * 16/12/2026; acesso no cadastro, proposta aprovada em 20/12/2026, migração
 * 20270209120000).
 *
 * Cuidador e profissional: sem convite. A pessoa já entra na clínica no
 * cadastro, e quem cuida de quem é a tela Escalas. Sem senha no painel: conta
 * criada agora → o servidor gera o link de primeiro acesso (vale 7 dias; a
 * pessoa cria a senha dela) e manda por e-mail; o painel mostra o mesmo link
 * para mandar pelo WhatsApp. Conta de antes → entra com a senha que já usa.
 *
 * Começa pelo CPF:
 *  - já é da clínica → mostra quem é e abre o cadastro dela;
 *  - já cadastrado aguardando paciente, ou com convite em aberto → avisa;
 *  - já tem conta no Cuidado em Dia → mostra o primeiro nome e o e-mail
 *    mascarados (os dados pessoais e a senha são da pessoa) → função → cadastra;
 *  - não tem conta → o administrativo preenche os dados → a conta é criada,
 *    a pessoa entra na clínica e recebe o link de primeiro acesso.
 * Nos dois últimos, dá para pôr as especialidades da pessoa (27/12/2026); quem
 * já tem conta chega com as dela (cadastro central, migração 20270312120000).
 */
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { cpfValido } from '@/componentes/cpf-do-familiar';
import { CampoEspecialidades, faltaEscolher, NENHUMA_ESPECIALIDADE, type EscolhaDeEspecialidades } from '@/componentes/equipe/campo-especialidades';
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
import { basePainel, cadastrarNaEquipe, pessoaNaClinica, type FuncaoNaClinica, type PessoaPeloCpf } from '@/servidor/contas';
import { avisoDeRetirada, definirEspecialidades } from '@/servidor/especialidades';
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
          { rotulo: 'Coordenador de Cuidados', valor: 'profissional' as const },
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

/** O texto da mensagem de acesso (WhatsApp, e-mail ou copiar). */
export function textoDoAcesso(d: {
  nome: string;
  nomeDaClinica: string;
  cpf: string | null;
  senha?: string | null;
  link?: { url: string; expiraEm: Date } | null;
  profissional?: boolean;
}): { texto: string; usuario: string; linhaDaSenha: string; enderecoDoPainel: string } {
  const enderecoDoPainel = `${basePainel()}/`;
  const digitos = (d.cpf ?? '').replace(/\D/g, '');
  const usuario = digitos.length === 11 ? `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}` : d.cpf || 'o seu CPF';
  const link = d.link ?? null;
  const validade = link ? `${link.expiraEm.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${link.expiraEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
  const linhaDaSenha = link
    ? `Crie a sua senha por este link (vale até ${validade}): ${link.url}`
    : d.senha
      ? `Senha inicial: ${d.senha}`
      : 'Senha: a que você já usa no Cuidado em Dia';
  const texto =
    `Olá, ${d.nome.trim().split(' ')[0]}!\n\nA ${d.nomeDaClinica} cadastrou você na equipe do Cuidado em Dia.\n\n` +
    `${linhaDaSenha}\nUsuário: ${usuario}\n\n` +
    `${d.senha ? 'No primeiro acesso, o app pede uma senha nova. ' : ''}` +
    `Abra o app Cuidado em Dia no celular e entre com o seu CPF e a senha${link ? ' que você criou' : ''}. Quando você entrar na escala de um paciente, o app avisa.` +
    (d.profissional ? `\n\nVocê também pode usar o painel da clínica: ${enderecoDoPainel}` : '');
  return { texto, usuario, linhaDaSenha, enderecoDoPainel };
}

/**
 * A mensagem de acesso ao app Cuidado em Dia, com "Enviar pelo WhatsApp"
 * (celular da pessoa, em wa.me) e "Copiar". Quando o servidor não mandou o
 * e-mail, aparece também "Enviar por e-mail" (abre o programa de e-mail).
 *  - com `link`: conta criada pela clínica; a pessoa cria a senha pelo link de
 *    primeiro acesso (vale 7 dias);
 *  - com `senha`: nova senha inicial (acesso bloqueado, na ficha da pessoa);
 *  - sem os dois: conta própria; entra com a senha que já usa.
 * Profissional: a mensagem diz também o endereço do painel.
 */
export function DadosDeAcesso({
  nome,
  email,
  cpf,
  senha,
  nomeDaClinica,
  telefone = null,
  link = null,
  emailEnviado = false,
  profissional = false,
}: {
  nome: string;
  email: string | null;
  cpf: string | null;
  senha: string | null;
  nomeDaClinica: string;
  telefone?: Telefone | null;
  link?: { url: string; expiraEm: Date } | null;
  emailEnviado?: boolean;
  profissional?: boolean;
}) {
  const avisar = useAvisos();
  const { texto, usuario, linhaDaSenha, enderecoDoPainel } = textoDoAcesso({ nome, nomeDaClinica, cpf, senha, link, profissional });
  const destino = (email ?? '').trim();
  const mailto = `mailto:${encodeURIComponent(destino)}?subject=${encodeURIComponent(`Seu acesso ao Cuidado em Dia - ${nomeDaClinica}`)}&body=${encodeURIComponent(texto)}`;
  const celular = telefone && telefone.numero.replace(/\D/g, '').length >= 10 ? telefone : null;
  return (
    <>
      {link && emailEnviado && destino ? <Faixa tom="sucesso" texto={`O e-mail com o link já foi enviado para ${destino}.`} /> : null}
      <Cartao gap={esp[2]}>
        <Texto peso="forte">Dados de acesso</Texto>
        {profissional ? <Texto>Painel: {enderecoDoPainel}</Texto> : null}
        <Texto>Usuário: {usuario}</Texto>
        <Texto>{linhaDaSenha}</Texto>
        {celular ? <Texto>Celular: {mascararTelefone(celular.numero, celular.ddi)}</Texto> : null}
      </Cartao>
      <Botao
        titulo="Enviar pelo WhatsApp"
        icone="whatsapp"
        largo
        desabilitado={!celular}
        onPress={() => {
          if (celular) void Linking.openURL(linkWhatsApp(celular, texto));
        }}
      />
      {!(link && emailEnviado) ? (
        <Botao
          titulo="Enviar por e-mail"
          icone="convite"
          variante="secundario"
          largo
          desabilitado={!destino}
          onPress={() => {
            if (Platform.OS === 'web') globalThis.location.href = mailto;
          }}
        />
      ) : null}
      <Botao
        titulo="Copiar a mensagem"
        variante="secundario"
        largo
        onPress={() =>
          void globalThis.navigator?.clipboard?.writeText(texto).then(
            () => avisar('Mensagem copiada. Cole numa conversa com a pessoa.'),
            () => avisar('Não foi possível copiar. Selecione e copie os dados acima.', 'erro')
          )
        }
      />
      <Texto suave pequeno>
        {celular ? '"Enviar pelo WhatsApp" abre o WhatsApp com a mensagem pronta para o celular da pessoa. ' : 'Sem celular no cadastro: use o e-mail ou copie a mensagem. '}
        {link && !emailEnviado ? 'O e-mail automático não saiu (falta ligar o envio no servidor ou o e-mail recusou): mande por um dos botões. ' : ''}
        {senha ? 'A senha inicial só aparece agora: depois de fechar, não dá para ver de novo. ' : ''}
        {link ? 'Se o link vencer, reenvie pela tela Equipe (coluna Acesso ao app) ou pela ficha da pessoa.' : ''}
      </Texto>
    </>
  );
}

export const escolhaDe = (m: { profissional: boolean; cuidador: boolean }): Escolha => (m.profissional && m.cuidador ? 'ambos' : m.profissional ? 'profissional' : 'cuidador');

export const ENDERECO_VAZIO: Endereco = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

/** Endereço preenchido o bastante para guardar (rua ou cidade); senão, nenhum. */
export const enderecoOuNulo = (e: Endereco): Endereco | null => (e.rua.trim() || e.cidade.trim() ? e : null);

/** As especialidades que a pessoa já tem no cadastro dela (vazio = conta nova). */
const especialidadesDe = (p: PessoaPeloCpf | null) => (p?.existe && !p.membro ? p.especialidades : []);

type Passo = 'cpf' | 'conta' | 'novo' | 'pronto';

export function CadastroDeMembro({
  clinica,
  nomeDaClinica,
  especialidadesDaClinica: sugestoes,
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
  /** As especialidades já cadastradas (sugestões). */
  especialidadesDaClinica: string[];
}) {
  const c = useCores();
  const avisar = useAvisos();
  const [passo, setPasso] = useState<Passo>('cpf');
  const [especialidades, setEspecialidades] = useState<EscolhaDeEspecialidades>(NENHUMA_ESPECIALIDADE);
  const [cpf, setCpf] = useState('');
  const [pessoa, setPessoa] = useState<PessoaPeloCpf | null>(null);
  /** Pessoa cadastrada: o link de primeiro acesso (conta nova) ou null (conta de antes). */
  const [acesso, setAcesso] = useState<{
    link: { url: string; expiraEm: Date } | null;
    emailEnviado: boolean;
    email: string | null;
    nome: string;
    telefone: Telefone | null;
  } | null>(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [celular, setCelular] = useState('');
  const [endereco, setEndereco] = useState<Endereco>(ENDERECO_VAZIO);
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
    setEscolha('cuidador');
    setEspecialidades(NENHUMA_ESPECIALIDADE);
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
      // Quem já tem conta chega com as especialidades dela; quem não tem, sem nenhuma.
      setEspecialidades({ escolhidas: especialidadesDe(r), digitando: '' });
      setPasso(r.existe && r.membro ? 'cpf' : ocupadoNaClinica(r) ? 'cpf' : r.existe ? 'conta' : 'novo');
    });

  const comProfissional = escolha !== 'cuidador';

  const mudarEspecialidades = (v: EscolhaDeEspecialidades) => {
    setEspecialidades(v);
    setErro(null);
  };
  const conferirEspecialidades = () => {
    const falta = faltaEscolher(especialidades);
    if (falta) throw new Error(falta);
  };
  /** A pessoa já está cadastrada: se as especialidades falharem, avisa e segue. */
  const salvarEspecialidades = async (usuarioId: string | null) => {
    // Não mexeu: ficam as que a pessoa já tinha no cadastro dela.
    if (especialidades.escolhidas.join('|') === especialidadesDe(pessoa).join('|')) return;
    try {
      if (!usuarioId) throw new Error('sem o id da pessoa');
      const retirada = avisoDeRetirada(await definirEspecialidades(clinica, usuarioId, especialidades.escolhidas));
      if (retirada) avisar(retirada.trim());
    } catch {
      avisar('Cadastro feito, mas as especialidades não foram salvas. Clique na pessoa, na tela Equipe, e tente de novo.', 'erro');
    }
  };

  const comConta = () =>
    executar(async () => {
      conferirEspecialidades();
      const r = await cadastrarNaEquipe(clinica, { cpf, nome: '', email: '', celular: '', endereco: null, funcoes: FUNCOES[escolha], vinculo, conselho: conselhoFinal });
      await salvarEspecialidades(r.usuarioId);
      await aoMudar();
      // Já é da clínica e já tem a senha dela: a mensagem diz para entrar com a senha de sempre.
      if (r.avisoPorEmail) avisar('Avisamos a pessoa por e-mail que ela entrou na equipe.');
      setAcesso({ link: null, emailEnviado: false, email: null, nome: pessoa?.existe ? pessoa.nome : '', telefone: null });
      setPasso('pronto');
    });

  const cadastrar = () =>
    executar(async () => {
      conferirEspecialidades();
      const r = await cadastrarNaEquipe(clinica, {
        cpf,
        nome: nome.trim(),
        email: email.trim(),
        celular,
        endereco: enderecoOuNulo(endereco),
        funcoes: FUNCOES[escolha],
        vinculo,
        conselho: conselhoFinal,
      });
      await salvarEspecialidades(r.usuarioId);
      await aoMudar();
      const telefone: Telefone = { ddi: '55', numero: celular.replace(/\D/g, ''), whatsapp: true };
      setAcesso({
        link: r.acesso ? { url: r.acesso.url, expiraEm: r.acesso.expiraEm } : null,
        emailEnviado: r.acesso?.emailEnviado === true,
        email: r.acesso?.email ?? email.trim(),
        nome: nome.trim(),
        telefone,
      });
      if (r.contaNova && !r.acesso) avisar('Cadastro feito, mas o link de primeiro acesso não saiu. Reenvie pela tela Equipe (coluna Acesso ao app).', 'erro');
      setPasso('pronto');
    });

  const prontoNovo = nome.trim().length >= 3 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && celular.replace(/\D/g, '').length >= 10;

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
          <CampoEspecialidades valor={especialidades} sugestoes={sugestoes} aoMudar={mudarEspecialidades} />
          <Texto suave pequeno>
            Sem convite: a pessoa entra na clínica agora e entra no app com a senha que já usa. Quem cuida de quem é a tela Escalas; quando ela entrar na escala de um paciente, o app avisa.
          </Texto>
        </>
      ) : null}

      {passo === 'novo' ? (
        <>
          <Faixa
            tom="info"
            texto="Este CPF ainda não tem conta. Preencha os dados: a conta é criada agora e a pessoa já entra na clínica, sem convite. Ela recebe por e-mail um link para criar a senha (vale 7 dias), e no fim você pode mandar o mesmo link pelo WhatsApp."
          />
          <Titulo nivel={3}>Dados da pessoa</Titulo>
          <Campo rotulo="Nome completo" value={nome} onChangeText={setNome} autoComplete="name" />
          <Campo rotulo="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" ajuda="Para onde vão os dados de acesso e os códigos de segurança." />
          <Campo rotulo="Celular com DDD" value={celular} onChangeText={(v) => setCelular(v.replace(/[^\d() -]/g, '').slice(0, 16))} keyboardType="phone-pad" placeholder="(11) 91234-5678" />
          <CamposEndereco titulo="Endereço (opcional)" valor={endereco} aoMudar={setEndereco} />
          <CamposDaFuncao escolha={escolha} aoEscolher={setEscolha} vinculo={vinculo} aoVinculo={setVinculo} sigla={conselho.sigla} uf={conselho.uf} numero={conselho.numero} aoConselho={setConselho} />
          <CampoEspecialidades valor={especialidades} sugestoes={sugestoes} aoMudar={mudarEspecialidades} />
        </>
      ) : null}

      {passo === 'pronto' && acesso ? (
        <>
          <Faixa tom="sucesso" texto={`${acesso.nome || 'A pessoa'} já faz parte da clínica. Agora é só pôr na escala (menu Escalas): o app avisa quando ela entrar.`} />
          <DadosDeAcesso
            nome={acesso.nome}
            email={acesso.email}
            cpf={cpf}
            senha={null}
            nomeDaClinica={nomeDaClinica}
            telefone={acesso.telefone}
            link={acesso.link}
            emailEnviado={acesso.emailEnviado}
            profissional={comProfissional}
          />
        </>
      ) : null}

      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Gaveta>
  );
}
