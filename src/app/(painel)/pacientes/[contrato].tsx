/**
 * pacientes/[contrato].tsx — página do paciente.
 *
 * Abas (ordem de 14/12): Indicadores, Plano de cuidados, Família, Chat, Equipe, Escala (20/12, técnico e
 * administrativo), Contatos, Estoque de Medicamentos, Registros e Contrato. Registros, Plano, Chat e Estoque (etapa 5: técnico e equipe do paciente;
 * o administrativo não vê registros), Equipe (o técnico monta), Família (só o
 * administrativo vê a família e convida) e Contrato (situação, andamento e ações
 * do administrativo).
 *
 * Acima das abas, a trilha "Preparação do paciente" (assistente, fase 1,
 * 26/12/2026) mostra as etapas do cadastro à escala; ela substituiu o cartão
 * "Andamento" da aba Contrato e some quando o paciente sai da preparação.
 */
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AdicionarFamiliar } from '@/componentes/contratos/adicionar-familiar';
import { PainelDeEscalas } from '@/componentes/escalas/painel-de-escalas';
import { CpfDoFamiliar, familiarCompleto, type ContaDoFamiliar } from '@/componentes/cpf-do-familiar';
import { AbaChat } from '@/componentes/paciente/aba-chat';
import { ConviteDaFamiliaEmAberto } from '@/componentes/paciente/convite-do-familiar';
import { AbaContatos } from '@/componentes/paciente/aba-contatos';
import { AbaEquipe } from '@/componentes/paciente/aba-equipe';
import { AbaEstoque } from '@/componentes/paciente/aba-estoque';
import { AbaPlano } from '@/componentes/paciente/aba-plano';
import { AbaRegistros } from '@/componentes/paciente/aba-registros';
import { AbaRelatorios } from '@/componentes/paciente/aba-relatorios';
import { AcoesDaRescisao, AndamentoDaRescisao, diasAteOFim } from '@/componentes/paciente/rescisao';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { AbaTurnos } from '@/componentes/paciente/aba-turnos';
import { CadastroDoPacienteGaveta } from '@/componentes/paciente/cadastro-do-paciente';
import { TrilhaDoPaciente } from '@/componentes/trilha/trilha-do-paciente';
import { useTrilha } from '@/componentes/trilha/use-trilha';
import { Abas } from '@/componentes/ui/abas';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { DuasColunas, Pagina } from '@/componentes/ui/pagina';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { useContratosAoVivo } from '@/servidor/ao-vivo';
import type { MinhaClinica } from '@/servidor/clinica';
import { fraseDoEnvio, trocarFamiliarIndicado } from '@/servidor/contas';
import { numeroDoContrato } from '@/servidor/contratos';
import {
  cancelarContrato,
  definirGestao,
  DESCRICAO_GESTAO,
  encerradoPorRescisao,
  idade,
  nomeDoPaciente,
  NOMES_CAMINHO,
  NOMES_GESTAO,
  pedidoRecusado,
  reenviarConviteDoFamiliar,
  rotuloDoEstado,
  tomDoEstado,
  verPaciente,
  type Gestao,
  type PacienteDetalhado,
} from '@/servidor/pacientes';
import { estoqueBaixo } from '@/servidor/estoque-paciente';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

type Aba = 'contrato' | 'familia' | 'plano' | 'turnos' | 'registros' | 'relatorios' | 'equipe' | 'escala' | 'contatos' | 'chat' | 'estoque';

const OPCOES_GESTAO: { valor: Gestao; rotulo: string }[] = [
  { valor: 'clinica', rotulo: NOMES_GESTAO.clinica },
  { valor: 'familia', rotulo: NOMES_GESTAO.familia },
];

/** Quem faz a gestão dos cuidados; o administrativo muda enquanto o contrato não começou. */
function GestaoDoContrato({ p, podeMudar, aoMudar }: { p: PacienteDetalhado; podeMudar: boolean; aoMudar: () => Promise<void> }) {
  const avisar = useAvisos();
  const [erro, setErro] = useState<string | null>(null);
  async function mudar(g: Gestao) {
    if (g === p.gestao) return;
    setErro(null);
    try {
      await definirGestao(p.contrato, g);
      avisar(`${NOMES_GESTAO[g]}.`);
      await aoMudar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <Cartao titulo="Gestão dos cuidados" gap={esp[2]}>
      {podeMudar ? <Filtros opcoes={OPCOES_GESTAO} valor={p.gestao} aoEscolher={(g) => void mudar(g)} /> : <Texto peso="forte">{NOMES_GESTAO[p.gestao]}</Texto>}
      <Texto suave>{DESCRICAO_GESTAO[p.gestao]}</Texto>
      {podeMudar ? (
        <Texto suave pequeno>
          Dá para mudar até o contrato começar.
        </Texto>
      ) : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Cartao>
  );
}

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ minWidth: 170, flex: 1, gap: 2 }}>
      <Texto suave pequeno>
        {rotulo}
      </Texto>
      <Texto peso="medio">{valor}</Texto>
    </View>
  );
}

/**
 * Formulário curto de CPF + nome (trocar o indicado ou convidar familiar). Com
 * o CPF completo, mostra o primeiro nome com asteriscos se a pessoa já tem conta.
 */
function ConvitePorCpf({
  clinica,
  titulo,
  botao,
  aoEnviar,
  aoCancelar,
}: {
  clinica: string;
  titulo: string;
  botao: string;
  aoEnviar: (cpf: string, nome: string) => Promise<void>;
  aoCancelar: () => void;
}) {
  const [cpf, setCpf] = useState('');
  const [nome, setNome] = useState('');
  const [conta, setConta] = useState<ContaDoFamiliar | null>(null);
  const aoConferir = useCallback((r: ContaDoFamiliar) => setConta(r), []);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  return (
    <View style={{ gap: esp[3] }}>
      <Texto peso="forte">{titulo}</Texto>
      <CpfDoFamiliar clinica={clinica} cpf={cpf} aoMudarCpf={setCpf} nome={nome} aoMudarNome={setNome} aoConferir={aoConferir} />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
        <Botao titulo="Cancelar" variante="secundario" onPress={aoCancelar} />
        <Botao
          titulo={botao}
          icone="convite"
          ocupado={ocupado}
          desabilitado={!familiarCompleto(cpf, nome, conta)}
          onPress={() => {
            setErro(null);
            setOcupado(true);
            void aoEnviar(cpf, nome.trim())
              .catch((e: unknown) => setErro(e instanceof Error ? e.message : String(e)))
              .finally(() => setOcupado(false));
          }}
        />
      </View>
    </View>
  );
}

function AbaContrato({ p, clinica, adm, aoMudar }: { p: PacienteDetalhado; clinica: string; adm: boolean; aoMudar: () => Promise<void> }) {
  const avisar = useAvisos();
  const [trocando, setTrocando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const aguardando = p.estado === 'aguardando_familiar' || p.estado === 'aguardando_titular';
  const familiarComProblema = p.familiar && ['recusado', 'vencido', 'cancelado'].includes(p.familiar.situacao);

  const recusado = pedidoRecusado(p);
  const texto = recusado
    ? `O titular recusou o pedido de contrato em ${data(p.fimEm)}. Nada mudou para a família. Para tentar de novo, use "Novo contrato" no menu Contratos com o mesmo CPF.`
    : p.estado === 'aguardando_titular'
      ? 'Esta pessoa já usava o Cuidado em Dia. O titular recebeu o pedido de contrato no app e precisa aprovar.'
      : p.estado === 'aguardando_familiar' && familiarComProblema
        ? 'O contrato ainda não começou: o familiar responsável não aceitou o convite.'
        : p.estado === 'aguardando_familiar'
        ? `O contrato começa quando ${p.familiar?.nome ?? 'o familiar responsável'} aceitar o convite no app.`
        : p.estado === 'ativo'
          ? p.gestao === 'familia'
            ? `Desde ${data(p.inicioEm)}. A família está no Plano Clínica, fornecido pela clínica, e continua fazendo a gestão dos cuidados pelo app.`
            : `Desde ${data(p.inicioEm)}. A família está no Plano Clínica, fornecido pela clínica, e acompanha tudo pelo app.`
          : p.estado === 'em_aviso'
            ? `Em aviso prévio: termina em ${data(p.encerraEm)}. Até lá a equipe continua cuidando normalmente.`
            : encerradoPorRescisao(p)
              ? `Contrato encerrado em ${data(p.fimEm)}. A clínica vê só os registros do período do contrato (${data(p.inicioEm)} a ${data(p.fimEm)}), sem registrar nem mudar nada.`
              : 'Contrato encerrado.';

  return (
    <DuasColunas
      principal={
        <>
          <Cartao titulo="Contrato" acao={<Etiqueta texto={rotuloDoEstado(p)} tom={tomDoEstado(p)} />}>
            {p.estado === 'em_aviso' ? (
              <Faixa tom="atencao" texto={`Termina em ${data(p.encerraEm)}: faltam ${diasAteOFim(p.encerraEm)} dias.`} />
            ) : null}
            <Texto>{texto}</Texto>
            {familiarComProblema ? <Faixa tom="atencao" texto="O familiar responsável não aceitou a tempo. Reenvie o convite ou indique outra pessoa." /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
              <Dado rotulo="Contrato" valor={numeroDoContrato(p.numero)} />
              <Dado rotulo="Familiar responsável" valor={p.familiar?.nome ?? (p.estado === 'aguardando_titular' ? 'o titular, se aprovar' : '—')} />
              <Dado rotulo="Início" valor={data(p.inicioEm)} />
              <Dado
                rotulo={encerradoPorRescisao(p) ? 'Depois do fim' : 'Plano da família'}
                valor={
                  p.estado === 'ativo' || p.estado === 'em_aviso'
                    ? 'Plano Clínica'
                    : encerradoPorRescisao(p) && p.gestao === 'familia'
                      ? 'a família segue como estava'
                      : encerradoPorRescisao(p)
                      ? p.rescisao?.caminho
                        ? NOMES_CAMINHO[p.rescisao.caminho]
                        : 'ninguém escolheu (Gratuito, só leitura até confirmar)'
                      : 'o atual dela'
                }
              />
            </View>
          </Cartao>
          {adm ? (
            <View style={{ flexDirection: 'row' }}>
              <Botao
                titulo="Abrir o contrato"
                icone="arquivo"
                variante="secundario"
                pequeno
                onPress={() => router.push({ pathname: '/contratos/[contrato]', params: { contrato: p.contrato } })}
              />
            </View>
          ) : null}
          {!pedidoRecusado(p) ? <GestaoDoContrato p={p} podeMudar={adm && aguardando} aoMudar={aoMudar} /> : null}
          {p.rescisao && (p.estado === 'em_aviso' || p.estado === 'encerrado') ? <AndamentoDaRescisao p={p} /> : null}
        </>
      }
      lateral={
        <Cartao titulo="Ações">
          {!adm ? (
            <Texto suave>As ações do contrato são do responsável administrativo.</Texto>
          ) : aguardando ? (
            <>
              {p.estado === 'aguardando_familiar' && !trocando ? (
                <>
                  {!familiarComProblema ? (
                    <Botao
                      titulo="Reenviar o convite"
                      variante="secundario"
                      largo
                      onPress={() =>
                        void reenviarConviteDoFamiliar(p.contrato).then(
                          () => {
                            avisar('Convite renovado por mais 30 dias.');
                            return aoMudar();
                          },
                          (e: unknown) => avisar(e instanceof Error ? e.message : String(e), 'erro')
                        )
                      }
                    />
                  ) : null}
                  <Botao titulo={familiarComProblema ? 'Convidar o familiar de novo ou outro' : 'Trocar o familiar responsável'} variante="secundario" largo onPress={() => setTrocando(true)} />
                </>
              ) : null}
              {trocando ? (
                <ConvitePorCpf
                  clinica={clinica}
                  titulo="Familiar responsável"
                  botao="Enviar o convite"
                  aoCancelar={() => setTrocando(false)}
                  aoEnviar={async (cpf, nome) => {
                    const email = await trocarFamiliarIndicado(p.contrato, cpf, nome);
                    setTrocando(false);
                    avisar(`Convite do familiar responsável feito. ${fraseDoEnvio(email)}`, email === 'enviado' || email === 'sem_conta' ? undefined : 'erro');
                    await aoMudar();
                  }}
                />
              ) : null}
              {!cancelando ? (
                <Botao titulo="Cancelar o contrato" variante="discreto" largo onPress={() => setCancelando(true)} />
              ) : (
                <Faixa
                  tom="atencao"
                  texto={
                    p.estado === 'aguardando_familiar'
                      ? 'O contrato é cancelado e o convite deixa de valer. Como ninguém da família entrou, o cadastro desta pessoa é apagado.'
                      : 'O pedido ao titular é cancelado. Nada muda para a família.'
                  }>
                  <View style={{ flexDirection: 'row', gap: esp[2] }}>
                    <Botao titulo="Voltar" variante="secundario" pequeno onPress={() => setCancelando(false)} />
                    <Botao
                      titulo="Cancelar o contrato"
                      variante="perigo"
                      pequeno
                      onPress={() =>
                        void cancelarContrato(p.contrato).then(
                          () => {
                            avisar('Contrato cancelado.');
                            router.replace('/pacientes');
                          },
                          (e: unknown) => avisar(e instanceof Error ? e.message : String(e), 'erro')
                        )
                      }
                    />
                  </View>
                </Faixa>
              )}
            </>
          ) : recusado ? (
            <Texto suave>O pedido foi recusado pelo titular. Ele sai desta lista 90 dias depois da recusa.</Texto>
          ) : encerradoPorRescisao(p) ? (
            <Texto suave>O contrato terminou. A família continua no app; a clínica guarda só a leitura do período do contrato.</Texto>
          ) : (
            <AcoesDaRescisao p={p} aoMudar={aoMudar} />
          )}
        </Cartao>
      }
    />
  );
}

function AbaFamilia({
  p,
  clinica,
  nomeDaClinica,
  adm,
  aoMudar,
}: {
  p: PacienteDetalhado;
  clinica: string;
  nomeDaClinica: string;
  adm: boolean;
  aoMudar: () => Promise<void>;
}) {
  const c = useCores();
  const avisar = useAvisos();
  const [convidando, setConvidando] = useState(false);
  // Convite em aberto que o administrativo abriu para ver, editar o CPF e reenviar.
  const [conviteAberto, setConviteAberto] = useState<string | null>(null);
  if (!adm || p.familia === null) {
    return (
      <Cartao>
        <EstadoVazio icone="pessoas" titulo="Só o responsável administrativo vê a família" />
      </Cartao>
    );
  }
  const podeConvidar = p.estado === 'aguardando_familiar' || p.estado === 'ativo' || p.estado === 'em_aviso';
  return (
    <DuasColunas
      principal={
        <Cartao
          titulo="Família"
          acao={podeConvidar && !convidando ? <Botao titulo="Adicionar familiar" icone="mais" variante="secundario" pequeno onPress={() => setConvidando(true)} /> : null}>
          {convidando ? (
            <AdicionarFamiliar
              clinica={clinica}
              nomeDaClinica={nomeDaClinica}
              contrato={p.contrato}
              aoTerminar={() => setConvidando(false)}
              aoAdicionar={(criada, email) => {
                avisar(`${criada ? 'Conta criada e convite feito.' : 'Convite feito.'} ${fraseDoEnvio(email)} A pessoa também aparece no contrato.`, email === 'enviado' ? undefined : 'erro');
                void aoMudar();
              }}
            />
          ) : null}
          {p.familia.length === 0 ? <Texto suave>Ninguém da família entrou ainda. O contrato começa quando o familiar responsável aceitar o convite.</Texto> : null}
          {p.familia.map((m) => (
            <View key={m.usuarioId} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
              <Avatar nome={m.nome} chave={m.usuarioId} />
              <View style={{ flex: 1 }}>
                <Texto peso="forte">{m.nome}</Texto>
                <Texto suave pequeno>
                  {m.papel === 'familiar' ? 'Familiar · acompanha pelo app' : m.papel}
                </Texto>
              </View>
              {m.indicado ? <Etiqueta texto="Responsável" tom="info" icone={null} /> : null}
            </View>
          ))}
          {p.convites.length > 0 ? <Titulo nivel={3}>Convites em aberto</Titulo> : null}
          {p.convites.map((v) => (
            <ConviteDaFamiliaEmAberto
              key={v.id}
              v={v}
              clinica={clinica}
              aberto={conviteAberto === v.id}
              aoAbrir={() => setConviteAberto(v.id)}
              aoFechar={() => setConviteAberto(null)}
              aoReenviar={async () => {
                setConviteAberto(null);
                await aoMudar();
              }}
            />
          ))}
        </Cartao>
      }
      lateral={
        <Cartao titulo="Como a família participa" gap={esp[2]}>
          {[
            'Acompanha tudo pelo app Cuidado em Dia.',
            'Convites por CPF; quem não tem conta ganha a conta com a senha inicial, criada aqui.',
            'Com o contrato, a família só acompanha: os cuidados ficam com a clínica.',
            'O familiar responsável assume o paciente se o contrato acabar.',
          ].map((t) => (
            <View key={t} style={{ flexDirection: 'row', gap: esp[2] }}>
              <Icone nome="ok" cor={c.sucesso} tamanho={17} />
              <Texto estilo={{ flex: 1 }}>{t}</Texto>
            </View>
          ))}
        </Cartao>
      }
    />
  );
}

/** Atualiza a página quando o contrato ou um convite da família muda (o familiar aceitou no app, por exemplo). */
function OuvirContratos({ aoMudar }: { aoMudar: () => void }) {
  useContratosAoVivo(aoMudar);
  return null;
}

function PaginaDoPaciente({ clinica }: { clinica: MinhaClinica }) {
  const { contrato, aba: abaPedida } = useLocalSearchParams<{ contrato: string; aba?: string }>();
  const [p, setP] = useState<PacienteDetalhado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba | null>(null);
  const [cadastroAberto, setCadastroAberto] = useState(false);
  const c = useCores();
  // Medicamentos no estoque mínimo ou abaixo (bolinha vermelha na aba Estoque de Medicamentos).
  const [abaixo, setAbaixo] = useState(0);
  const vejo = !!p?.vejoRegistros;
  useEffect(() => {
    if (!contrato || !vejo) return;
    let vivo = true;
    void estoqueBaixo(contrato).then((n) => vivo && setAbaixo(n));
    return () => {
      vivo = false;
    };
  }, [contrato, vejo]);

  const carregar = useCallback(async () => {
    if (!contrato) return;
    try {
      setP(await verPaciente(contrato));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [contrato]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  // Assistente (fase 1, 26/12/2026): a trilha de preparação deste paciente. Recarrega
  // quando uma aba muda algo (equipe, plano, escala, contrato), para a etapa andar na hora.
  const soEste = useMemo(() => (p ? [p] : []), [p]);
  const [versaoDaTrilha, setVersaoDaTrilha] = useState(0);
  const trilha = useTrilha(clinica, soEste, versaoDaTrilha).get(p?.contrato ?? '');
  const aoMudar = useCallback(async () => {
    await carregar();
    setVersaoDaTrilha((v) => v + 1);
  }, [carregar]);
  const aoMudarEscala = useCallback(() => setVersaoDaTrilha((v) => v + 1), []);

  if (!p) {
    return <Pagina>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}</Pagina>;
  }
  const adm = clinica.administrativo;
  const comecou = p.estado === 'ativo' || p.estado === 'em_aviso';
  // Etapa 5: Registros e Plano para quem vê registros (técnico e equipe; o administrativo não, D3);
  // Família só para o técnico e o administrativo.
  const encerrado = encerradoPorRescisao(p);
  // Etapa 6: depois do fim, só Registros (do período, só leitura) e Contrato.
  // Ordem pedida em 26/12: Indicadores, Plano de cuidados, Turnos, Escala, Equipe, Família,
  // Estoque de Medicamentos, Contatos, Chat, Contrato e Registros (cada uma só para quem pode vê-la).
  // Família, que o pedido não citou, fica junto da Equipe.
  const vr = p.vejoRegistros;
  const alertaDoEstoque = abaixo > 0 ? (abaixo === 1 ? '1 medicamento no estoque mínimo' : `${abaixo} medicamentos no estoque mínimo`) : undefined;
  const todas: ({ rotulo: string; valor: Aba; alerta?: string } | false)[] = encerrado
    ? [
        vr && { rotulo: 'Indicadores', valor: 'relatorios' },
        vr && { rotulo: 'Chat', valor: 'chat' },
        { rotulo: 'Contrato', valor: 'contrato' },
        vr && { rotulo: 'Registros', valor: 'registros' },
      ]
    : [
        vr && { rotulo: 'Indicadores', valor: 'relatorios' },
        vr && { rotulo: 'Plano de cuidados', valor: 'plano' },
        vr && { rotulo: 'Turnos', valor: 'turnos' },
        // Escala de cuidadores deste paciente (20/12/2026): técnico e administrativo.
        comecou && (clinica.tecnico || adm) && { rotulo: 'Escala', valor: 'escala' },
        comecou && { rotulo: 'Equipe', valor: 'equipe' },
        (clinica.tecnico || adm) && { rotulo: 'Família', valor: 'familia' },
        vr && { rotulo: 'Estoque de Medicamentos', valor: 'estoque', alerta: alertaDoEstoque },
        comecou && { rotulo: 'Contatos', valor: 'contatos' },
        vr && { rotulo: 'Chat', valor: 'chat' },
        { rotulo: 'Contrato', valor: 'contrato' },
        vr && { rotulo: 'Registros', valor: 'registros' },
      ];
  const abas = todas.filter((a): a is { rotulo: string; valor: Aba; alerta?: string } => !!a);
  // A aba pode vir no endereço (?aba=plano), por exemplo de um link do Início.
  const escolhida = aba ?? (abaPedida as Aba | undefined);
  const abaAtual: Aba = escolhida && abas.some((x) => x.valor === escolhida) ? escolhida : abas[0].valor;
  return (
    <Pagina>
      <OuvirContratos
        aoMudar={() => {
          // O contrato que começa ganha abas novas: a pessoa continua na aba em que está.
          setAba(abaAtual);
          void carregar();
        }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
        <Botao titulo="Pacientes" variante="discreto" pequeno onPress={() => router.navigate('/pacientes')} />
        <Texto suave>›</Texto>
        <Texto suave linhas={1}>
          {nomeDoPaciente(p)}
        </Texto>
      </View>
      {/* Clicar no cabeçalho abre o cadastro completo do paciente (pedido do Everson em 27/12/2026). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir o cadastro completo de ${nomeDoPaciente(p)}`}
        onPress={() => setCadastroAberto(true)}
        style={(s) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: esp[4],
          flexWrap: 'wrap',
          alignSelf: 'flex-start',
          padding: esp[2],
          margin: -esp[2],
          borderRadius: raio.g,
          backgroundColor: (s as { hovered?: boolean }).hovered ? c.superficie2 : 'transparent',
        })}>
        <Avatar nome={nomeDoPaciente(p)} chave={p.contrato} tamanho={56} />
        <View style={{ minWidth: 220, gap: esp[1] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
            <Titulo>{nomeDoPaciente(p)}</Titulo>
            <Icone nome="lapis" cor={c.textoSuave} tamanho={18} />
          </View>
          <Texto suave>{p.nome ? [idade(p.nascimento), p.nascimento ? `nascimento ${p.nascimento}` : null].filter(Boolean).join(' · ') || '—' : 'Pedido de contrato a quem já usa o app'}</Texto>
          <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
            <Etiqueta texto={rotuloDoEstado(p)} tom={tomDoEstado(p)} />
            {p.estado === 'ativo' || p.estado === 'em_aviso' ? <Etiqueta texto="Plano Clínica" tom="info" icone="predio" /> : null}
            {p.gestao === 'familia' ? <Etiqueta texto={NOMES_GESTAO.familia} tom="neutra" icone="pessoas" /> : null}
          </View>
        </View>
      </Pressable>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {encerrado ? (
        <Faixa
          tom="info"
          texto={`Contrato encerrado em ${data(p.fimEm)}. Você vê só os registros do período do contrato (${data(p.inicioEm)} a ${data(p.fimEm)}), sem poder registrar nem mudar nada.`}
        />
      ) : null}
      {!encerrado && trilha?.emPreparacao ? <TrilhaDoPaciente etapas={trilha.etapas} abaAtual={abaAtual} aoAbrir={setAba} /> : null}
      <CadastroDoPacienteGaveta contrato={p.contrato} aberta={cadastroAberto} aoFechar={() => setCadastroAberto(false)} aoMudar={carregar} />
      <Abas<Aba> abas={abas} valor={abaAtual} aoEscolher={setAba} />
      {abaAtual === 'registros' ? (
        <AbaRegistros contrato={p.contrato} encerrado={encerrado} />
      ) : abaAtual === 'relatorios' ? (
        <AbaRelatorios p={p} encerrado={encerrado} />
      ) : abaAtual === 'plano' ? (
        <AbaPlano p={p} tecnico={clinica.tecnico} aoMudar={aoMudar} />
      ) : abaAtual === 'turnos' ? (
        <AbaTurnos p={p} aoMudar={aoMudar} />
      ) : abaAtual === 'equipe' ? (
        <AbaEquipe p={p} clinica={clinica.id} nomeDaClinica={clinica.nome} aoMudar={aoMudar} />
      ) : abaAtual === 'escala' ? (
        <PainelDeEscalas org={clinica.id} contrato={p.contrato} aoMudar={aoMudarEscala} />
      ) : abaAtual === 'chat' ? (
        <AbaChat contrato={p.contrato} />
      ) : abaAtual === 'contatos' ? (
        <AbaContatos p={p} />
      ) : abaAtual === 'estoque' ? (
        <AbaEstoque p={p} aoAtualizar={setAbaixo} />
      ) : abaAtual === 'familia' ? (
        <AbaFamilia p={p} clinica={clinica.id} nomeDaClinica={clinica.nome} adm={adm} aoMudar={aoMudar} />
      ) : (
        <AbaContrato p={p} clinica={clinica.id} adm={adm} aoMudar={aoMudar} />
      )}
    </Pagina>
  );
}

export default function TelaDoPaciente() {
  return <ComClinica>{(clinica) => <PaginaDoPaciente clinica={clinica} />}</ComClinica>;
}
