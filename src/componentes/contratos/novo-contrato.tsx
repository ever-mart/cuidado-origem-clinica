/**
 * novo-contrato.tsx — "Novo contrato" (gaveta do menu Contratos). É o único
 * jeito de entrar um paciente novo na clínica (pedido de 16/12/2026: o botão
 * "Novo paciente" saiu da tela de Pacientes).
 *
 *  1. CPF da pessoa cuidada → o painel pergunta se ela já usa o Cuidado em Dia;
 *  2a. pessoa nova: dados do paciente, quem faz a gestão, o familiar responsável,
 *      outros familiares (opcional) e o aviso prévio → cria tudo de uma vez.
 *      Familiares sem conta ganham a conta com a senha inicial;
 *  2b. pessoa que já usa o app: pedido ao titular (gestão e aviso prévio). A
 *      família é a dele, no app: o painel não cadastra familiares aqui;
 *  3. pronto: o número do contrato e os dados de acesso de quem teve a conta
 *     criada (só nesta hora).
 *
 * O aviso prévio fica no contrato: é combinado aqui e aparece na página do
 * contrato.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import {
  AcessosDosFamiliares,
  faltaNoFamiliar,
  familiarVazio,
  FormularioDoFamiliar,
  paraEnviar,
  temConta,
  type AcessoCriado,
  type FamiliarNoFormulario,
} from '@/componentes/contratos/familiar-do-contrato';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Icone } from '@/componentes/ui/icone';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { dataDoFormulario } from '@/servidor/clinica';
import { verificarCpfDoPaciente } from '@/servidor/contas';
import { criarContrato, numeroDoContrato, type ContratoCriado } from '@/servidor/contratos';
import { DESCRICAO_GESTAO, NOMES_GESTAO, type Gestao } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Passo = 'cpf' | 'novo' | 'existente' | 'pronto';

const MAX_OUTROS = 10;

const OPCOES_GESTAO: { valor: Gestao; rotulo: string }[] = [
  { valor: 'clinica', rotulo: NOMES_GESTAO.clinica },
  { valor: 'familia', rotulo: NOMES_GESTAO.familia },
];

const SE_APROVAR: Record<Gestao, string[]> = {
  clinica: [
    'o contrato começa e a família passa ao Plano Clínica;',
    'o titular vira o familiar responsável;',
    'quem é Responsável na família passa a só acompanhar: os cuidados ficam com a clínica;',
    'o histórico da pessoa continua com a família.',
  ],
  familia: [
    'o contrato começa e a família passa ao Plano Clínica;',
    'a família continua fazendo a gestão dos cuidados: ninguém perde o papel;',
    'a equipe da clínica entra como Cuidador e a clínica ajusta os turnos;',
    'o histórico da pessoa continua com a família.',
  ],
};

/** Quem faz a gestão dos cuidados (escolha do administrativo). */
function EscolhaDaGestao({ valor, aoEscolher }: { valor: Gestao; aoEscolher: (g: Gestao) => void }) {
  return (
    <>
      <Titulo nivel={3}>Quem faz a gestão dos cuidados</Titulo>
      <Filtros opcoes={OPCOES_GESTAO} valor={valor} aoEscolher={aoEscolher} />
      <Texto suave pequeno>
        {DESCRICAO_GESTAO[valor]}
      </Texto>
    </>
  );
}

export function NovoContrato({
  clinica,
  nomeDaClinica,
  aberta,
  aoFechar,
  aoCriar,
}: {
  clinica: string;
  nomeDaClinica: string;
  aberta: boolean;
  aoFechar: () => void;
  aoCriar: (r: ContratoCriado) => void;
}) {
  const c = useCores();
  const [passo, setPasso] = useState<Passo>('cpf');
  const [cpf, setCpf] = useState('');
  const [nome, setNome] = useState('');
  const [nascimento, setNascimento] = useState('');
  const [indicado, setIndicado] = useState<FamiliarNoFormulario>(familiarVazio);
  const [outros, setOutros] = useState<FamiliarNoFormulario[]>([]);
  const [nomeExistente, setNomeExistente] = useState<string | null>(null);
  const [aviso, setAviso] = useState('30');
  const [gestao, setGestao] = useState<Gestao>('clinica');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [criado, setCriado] = useState<ContratoCriado | null>(null);
  const [acessos, setAcessos] = useState<AcessoCriado[]>([]);
  // Quem já tinha conta e não recebeu o e-mail (o painel só sabe o primeiro nome, com asteriscos).
  const [comContaSemEmail, setComContaSemEmail] = useState<string[]>([]);
  const emailsQueFaltaram = criado ? criado.emails.filter((e) => e !== 'enviado').length : 0;

  function fechar() {
    // As senhas iniciais saem da memória da tela aqui.
    setPasso('cpf');
    setCpf('');
    setNome('');
    setNascimento('');
    setIndicado(familiarVazio());
    setOutros([]);
    setNomeExistente(null);
    setAviso('30');
    setGestao('clinica');
    setErro(null);
    setCriado(null);
    setAcessos([]);
    setComContaSemEmail([]);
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

  const avisoDias = Number(aviso);
  const avisoOk = Number.isInteger(avisoDias) && avisoDias >= 7 && avisoDias <= 365;
  const cpfCompleto = cpf.replace(/\D/g, '').length === 11;
  const todos = [indicado, ...outros];
  const cpfs = todos.map((f) => f.cpf.replace(/\D/g, '')).filter((d) => d.length === 11);
  const repetido = new Set(cpfs).size !== cpfs.length || cpfs.includes(cpf.replace(/\D/g, ''));
  const faltas = todos.map(faltaNoFamiliar);
  const prontoNovo = nome.trim().length >= 3 && dataDoFormulario(nascimento) !== null && avisoOk && !repetido && faltas.every((f) => f === null);

  const continuar = () =>
    executar(async () => {
      const r = await verificarCpfDoPaciente(clinica, cpf);
      if (r.temContrato) throw new Error('Esta pessoa já tem um contrato com uma clínica (ou um pedido em andamento).');
      setNomeExistente(r.nome);
      setPasso(r.existe ? 'existente' : 'novo');
    });

  const criar = () =>
    executar(async () => {
      const novo = passo === 'novo';
      const r = await criarContrato({
        clinica,
        cpf,
        nome: novo ? nome.trim() : '',
        nascimento: novo ? nascimento : '',
        avisoDias,
        gestao,
        indicado: novo ? paraEnviar(indicado) : null,
        outros: novo ? outros.map(paraEnviar) : [],
      });
      const enviados = novo ? todos : [];
      setAcessos(
        enviados
          .map((f, i) => ({ f, i }))
          .filter(({ f, i }) => r.contas[i] === 'criada' && !temConta(f))
          .map(({ f, i }) => ({ nome: f.nome.trim(), cpf: f.cpf.replace(/\D/g, ''), email: f.email.trim().toLowerCase(), senha: f.senha, envio: r.emails[i] }))
      );
      setComContaSemEmail(enviados.filter((f, i) => r.contas[i] !== 'criada' && r.emails[i] !== 'enviado').map((f) => f.conta?.nome ?? f.cpf));
      setCriado(r);
      setPasso('pronto');
      aoCriar(r);
    });

  const rodape =
    passo === 'cpf' ? (
      <>
        <Botao titulo="Cancelar" variante="secundario" onPress={fechar} />
        <Botao titulo="Continuar" ocupado={ocupado} desabilitado={!cpfCompleto} onPress={() => void continuar()} />
      </>
    ) : passo === 'pronto' ? (
      <>
        <Botao titulo="Fechar" variante="secundario" onPress={fechar} />
        {criado ? (
          <Botao
            titulo="Ver o contrato"
            icone="arquivo"
            onPress={() => {
              const id = criado.contrato;
              fechar();
              router.push({ pathname: '/contratos/[contrato]', params: { contrato: id } });
            }}
          />
        ) : null}
      </>
    ) : (
      <>
        <Botao titulo="Voltar" variante="secundario" desabilitado={ocupado} onPress={() => setPasso('cpf')} />
        {passo === 'novo' ? (
          <Botao titulo="Criar o contrato" icone="convite" ocupado={ocupado} desabilitado={!prontoNovo} onPress={() => void criar()} />
        ) : (
          <Botao titulo="Enviar o pedido ao titular" icone="convite" ocupado={ocupado} desabilitado={!avisoOk} onPress={() => void criar()} />
        )}
      </>
    );

  const subtitulo =
    passo === 'cpf'
      ? 'Passo 1 de 2 · CPF da pessoa cuidada'
      : passo === 'novo'
        ? 'Passo 2 de 2 · paciente, família e contrato'
        : passo === 'existente'
          ? 'Passo 2 de 2 · pedido de contrato'
          : criado
            ? numeroDoContrato(criado.numero)
            : '';

  return (
    <Gaveta aberta={aberta} titulo="Novo contrato" subtitulo={subtitulo} aoFechar={fechar} rodape={rodape}>
      {passo === 'cpf' ? (
        <>
          <Texto suave>Começamos pelo CPF da pessoa cuidada, para saber se ela já usa o Cuidado em Dia.</Texto>
          <Campo rotulo="CPF da pessoa cuidada" mascara="cpf" placeholder="000.000.000-00" value={cpf} onChangeText={setCpf} onSubmitEditing={() => cpfCompleto && void continuar()} />
        </>
      ) : null}

      {passo === 'novo' ? (
        <>
          <Titulo nivel={3}>Paciente</Titulo>
          <Campo rotulo="CPF" value={cpf} editable={false} />
          <Campo rotulo="Nome completo" value={nome} onChangeText={setNome} />
          <Campo
            rotulo="Data de nascimento"
            mascara="data"
            placeholder="dd/mm/aaaa"
            value={nascimento}
            onChangeText={setNascimento}
            erro={nascimento.length === 10 && !dataDoFormulario(nascimento) ? 'Data inválida.' : null}
          />
          <Texto suave pequeno>
            Alergias, dependência, endereço e o resto do cadastro do paciente ficam para depois, na página dele.
          </Texto>
          <EscolhaDaGestao valor={gestao} aoEscolher={setGestao} />
          <FormularioDoFamiliar
            clinica={clinica}
            titulo="Familiar responsável"
            explicacao={
              gestao === 'familia'
                ? 'Vira o Responsável titular e faz a gestão dos cuidados no app. O contrato começa quando essa pessoa aceitar o convite no app.'
                : 'Quem assume o paciente se o contrato acabar. O contrato começa quando essa pessoa aceitar o convite no app.'
            }
            valor={indicado}
            aoMudar={setIndicado}
          />
          {outros.map((f, i) => (
            <FormularioDoFamiliar
              key={f.chave}
              clinica={clinica}
              titulo={`Outro familiar ${i + 1}`}
              explicacao={i === 0 ? 'Acompanha o paciente pelo app. Recebe o convite junto com o contrato.' : undefined}
              valor={f}
              aoMudar={(novo) => setOutros((l) => l.map((x) => (x.chave === f.chave ? novo : x)))}
              aoRemover={() => setOutros((l) => l.filter((x) => x.chave !== f.chave))}
            />
          ))}
          {outros.length < MAX_OUTROS ? (
            <Botao titulo="Adicionar outro familiar" icone="mais" variante="secundario" onPress={() => setOutros((l) => [...l, familiarVazio()])} />
          ) : null}
          {repetido ? <Faixa tom="atencao" texto="O mesmo CPF aparece duas vezes (ou é o CPF do paciente). Cada pessoa entra uma vez só." /> : null}
          <Titulo nivel={3}>Contrato</Titulo>
          <Campo
            rotulo="Aviso prévio (dias)"
            mascara="numero"
            value={aviso}
            onChangeText={setAviso}
            ajuda="Combinado com a família. Vale para os dois lados se o contrato for rescindido."
            erro={aviso && !avisoOk ? 'De 7 a 365 dias.' : null}
          />
          {!prontoNovo && faltas.some((f) => f !== null) ? (
            <Texto suave pequeno>
              Falta: {todos.map((f, i) => (faltas[i] ? `${i === 0 ? 'familiar responsável' : `outro familiar ${i}`} (${faltas[i]})` : null)).filter(Boolean).join('; ')}.
            </Texto>
          ) : null}
        </>
      ) : null}

      {passo === 'existente' ? (
        <>
          <View style={{ flexDirection: 'row', gap: esp[3] }}>
            <Icone nome="relogio" cor={c.info} />
            <View style={{ flex: 1, gap: esp[1] }}>
              <Texto peso="forte">Esta pessoa já usa o Cuidado em Dia{nomeExistente ? `: ${nomeExistente}` : ''}</Texto>
              <Texto suave>
                Por privacidade, o painel mostra só o primeiro nome. O titular da família recebe o pedido no app e decide. A família é a que já está no app: não há
                familiares para cadastrar aqui.
              </Texto>
            </View>
          </View>
          <EscolhaDaGestao valor={gestao} aoEscolher={setGestao} />
          <Texto>Se o titular aprovar:</Texto>
          <View style={{ gap: esp[2] }}>
            {SE_APROVAR[gestao].map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: esp[2] }}>
                <Icone nome="ok" cor={c.sucesso} tamanho={17} />
                <Texto estilo={{ flex: 1 }}>{t}</Texto>
              </View>
            ))}
          </View>
          <Campo rotulo="Aviso prévio (dias)" mascara="numero" value={aviso} onChangeText={setAviso} erro={aviso && !avisoOk ? 'De 7 a 365 dias.' : null} />
        </>
      ) : null}

      {passo === 'pronto' && criado ? (
        <>
          <Faixa
            tom={emailsQueFaltaram === 0 ? 'sucesso' : 'atencao'}
            texto={
              criado.tipo === 'pedido'
                ? `Contrato ${numeroDoContrato(criado.numero)} criado como pedido ao titular. Ele aprova no app.`
                : `Contrato ${numeroDoContrato(criado.numero)} criado. ${
                    emailsQueFaltaram === 0
                      ? criado.emails.length === 1
                        ? 'O convite foi enviado por e-mail'
                        : `Os ${criado.emails.length} convites foram enviados por e-mail`
                      : `O convite já aparece no app, mas ${emailsQueFaltaram} de ${criado.emails.length} e-mails não ${emailsQueFaltaram === 1 ? 'saiu' : 'saíram'}${criado.emails.includes('limite') ? ' (limite de envios atingido)' : ''}: veja abaixo quem avisar`
                  }. O contrato começa quando o familiar responsável aceitar no app.`
            }
          />
          {comContaSemEmail.length > 0 ? (
            <Texto>
              Já {comContaSemEmail.length === 1 ? 'tem' : 'têm'} conta e o e-mail não saiu, avise para abrir o app e aceitar o convite: {comContaSemEmail.join(', ')}.
            </Texto>
          ) : null}
          <AcessosDosFamiliares acessos={acessos} nomeDaClinica={nomeDaClinica} />
        </>
      ) : null}

      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Gaveta>
  );
}
