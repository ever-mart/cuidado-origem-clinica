/**
 * painel-de-escalas.tsx — o miolo da tela Escalas, usado também na aba
 * "Escala" da página do paciente (pedido do Everson em 20/12/2026; nela o
 * paciente fica fixo e a caixa de seleção de paciente some).
 *
 * Escalas: quem cuida de cada paciente em cada turno (pedido do
 * Everson em 20/12/2026; protótipo aprovado no mesmo dia).
 *
 * - Grade da semana: pacientes e turnos nas linhas, domingo a sábado nas
 *   colunas (pedido do Everson em 25/12/2026), uma vaga por cuidador que o turno pede.
 * - Escala fixa (azul) se repete toda semana; troca (amarela) vale só para o
 *   dia. A escolha "Toda semana / Só neste dia" vale para tudo que se faz na
 *   tela. "Voltar à escala fixa" desfaz as trocas do dia.
 * - Clique numa vaga: à direita, a lista de cuidadores (da equipe e livres
 *   primeiro, com as horas da semana; ocupados avisados). Na aba Escala de um
 *   paciente, só quem já está na equipe dele (pedido do Everson em 26/12/2026).
 *   No menu Escalas, com todos os pacientes, aparecem também os de fora da
 *   equipe, e quem é escalado entra na equipe do paciente junto (só o
 *   responsável técnico; o banco confere).
 * - Mudança na escala fixa vale do dia clicado em diante; dias que já passaram
 *   ficam como estavam e não se mexem mais (pedido do Everson em 20/12/2026;
 *   migração 20270206120000).
 * - Pincel: escolha um cuidador na lista e clique nas vagas para escalar.
 * - Borracha (acima da lista): clique nas vagas para tirar quem está escalado
 *   (toda semana ou só no dia, como o resto da tela). Caixa de pesquisa por
 *   nome acima dos cuidadores (pedido do Everson em 20/12/2026), também por
 *   CPF, pelo mesmo caminho da Equipe (useBuscaPorCpf, pedido de 21/12/2026).
 * - Visão "Por cuidador": a semana de cada pessoa, com as horas.
 * - Layout da equipe (opção A escolhida pelo Everson em 22/12/2026): "Toda semana / Só neste
 *   dia" fica na barra do topo, com as explicações atrás de "Como funciona?"; os números da
 *   semana viram uma faixa fina; na coluna da direita, título, pesquisa e borracha ficam numa
 *   linha só e as linhas da equipe são mais baixas. No computador a coluna fica presa na tela
 *   ao rolar a grade (position sticky, só na web) e a lista rola por dentro.
 * Técnico e administrativo. As regras ficam no banco
 * (migração 20270205120000 do Cuidado em Dia).
 * - Aviso da escala (migração 20270209120000): quem entra ou sai da escala de
 *   um paciente recebe um aviso no celular, uns 10 a 15 minutos depois da
 *   última mudança. Quem ainda não usa o app aparece com "sem app": avise de
 *   outro jeito.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import { useBuscaPorCpf } from '@/componentes/busca-por-cpf';
import { baseDoTurno, chaveDaCelula, contarSemana, resumirSemana, diasDaSemana, formatarHoras, horarioCurto, horarioDoTurno, HORAS_NA_SEMANA, ocupadoEm, domingoDaSemana, type CelulaDaVaga, type ContasDaSemana } from '@/componentes/escalas/semana';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao, BotaoIcone } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { normalizar, SelecaoDigitavel } from '@/componentes/ui/selecao-digitavel';
import { Texto } from '@/componentes/ui/texto';
import { turnoNoDia } from '@/regras/plantao/janela';
import { NOMES_DIAS } from '@/regras/turnos/horario';
import { acessosDaEquipe } from '@/servidor/clinica';
import { mensagemDoErro } from '@/servidor/cliente';
import { diaDaSemana, escalar, lerEscala, voltarEscalaFixa, type DadosDaEscala, type PacienteDaEscala } from '@/servidor/escalas';
import type { TurnoDoPlano } from '@/servidor/paciente-clinico';
import { useCores } from '@/tema/tema';
import { esp, fonte, quebra, raio } from '@/tema/tokens';

type Alcance = 'fixa' | 'dia';
type Visao = 'paciente' | 'cuidador';
type Selecao = { contrato: string; turnoId: string; dia: string; vaga: number };

/** Valor do pincel quando a ferramenta é a borracha (apaga em vez de escalar). */
const BORRACHA = '__borracha__';

const SIGLA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const primeiroNome = (n: string) => n.split(' ')[0];
const LARGURA_TURNO = 150;
const LARGURA_MIN_DIA = 80;

function rotuloDaSemana(dias: string[]): string {
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const [a, b] = [dias[0], dias[6]];
  const dA = Number(a.slice(8, 10));
  const dB = Number(b.slice(8, 10));
  const mA = meses[Number(a.slice(5, 7)) - 1];
  const mB = meses[Number(b.slice(5, 7)) - 1];
  return mA === mB ? `${dA} a ${dB} de ${mB}` : `${dA} de ${mA} a ${dB} de ${mB}`;
}

/** `contrato`: só este paciente (aba Escala da página do paciente). */
export function PainelDeEscalas({ org, contrato, aoMudar }: { org: string; contrato?: string; aoMudar?: () => void }) {
  const c = useCores();
  const avisar = useAvisos();
  const { width, height } = useWindowDimensions();
  const [semana, setSemana] = useState(0);
  const [ajuda, setAjuda] = useState(false);
  const [dados, setDados] = useState<DadosDaEscala | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [alcance, setAlcance] = useState<Alcance>('fixa');
  const [visao, setVisao] = useState<Visao>('paciente');
  const [filtro, setFiltro] = useState(contrato ?? 'todos');
  const [sel, setSel] = useState<Selecao | null>(null);
  const [pincel, setPincel] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Quem ainda não usa o app (não recebe o aviso da escala). Servidor sem a migração 20270209120000: ninguém marcado.
  const [semApp, setSemApp] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!org) return;
    let vivo = true;
    acessosDaEquipe(org).then(
      (m) => vivo && setSemApp(new Set([...m.values()].filter((a) => !a.temApp).map((a) => a.usuarioId))),
      () => undefined
    );
    return () => {
      vivo = false;
    };
  }, [org]);

  const domingo = useMemo(() => domingoDaSemana(new Date(), semana), [semana]);
  const dias = useMemo(() => diasDaSemana(domingo), [domingo]);

  const busca = useRef(0);
  const carregar = useCallback(() => {
    if (!org) return;
    const n = ++busca.current;
    lerEscala(org, dias[0], dias[6]).then(
      (d) => n === busca.current && (setDados(d), setErro(null)),
      (e) => n === busca.current && setErro(mensagemDoErro(e))
    );
  }, [org, dias]);
  useEffect(carregar, [carregar]);
  const irParaSemana = (n: number) => {
    setSemana(n);
    setDados(null);
    setSel(null);
  };

  const contas = useMemo(() => (dados ? contarSemana(dados, dias) : null), [dados, dias]);

  const nome = (id: string) => dados?.nomes.get(id) ?? '(sem nome)';

  async function mudar(alvo: Selecao, usuario: string | null) {
    if (!dados || ocupado) return;
    setOcupado(true);
    try {
      // Sem mensagem de confirmação ao escalar ou tirar (pincel, borracha ou vaga clicada): a grade
      // já mostra a mudança (pedido do Everson em 22/12/2026). Erro continua aparecendo.
      await escalar(alvo.contrato, alvo.turnoId, alvo.vaga, usuario, alcance === 'fixa' ? { diaSemana: diaDaSemana(alvo.dia), desde: alvo.dia } : { dia: alvo.dia });
      setSel(null);
      carregar();
      aoMudar?.();
    } catch (e) {
      avisar(mensagemDoErro(e), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  async function voltar(alvo: Selecao) {
    setOcupado(true);
    try {
      await voltarEscalaFixa(alvo.contrato, alvo.turnoId, alvo.dia);
      avisar(`Voltou à escala fixa em ${ddmm(alvo.dia)}.`);
      setSel(null);
      carregar();
      aoMudar?.();
    } catch (e) {
      avisar(mensagemDoErro(e), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  const clicarVaga = (alvo: Selecao) => {
    // Dias que já passaram ficam como estavam (o banco também recusa).
    if (dados && alvo.dia < dados.hoje) return;
    if (pincel === BORRACHA) {
      // Borracha: só apaga vaga preenchida; vaga vazia fica como está.
      const v = contas?.celulas.get(chaveDaCelula(alvo.contrato, alvo.turnoId, alvo.dia))?.find((x) => x.vaga === alvo.vaga);
      if (v?.usuarioId) void mudar(alvo, null);
    } else if (pincel) {
      // Na aba Escala do paciente, só quem já está na equipe dele; no menu Escalas, quem é
      // escalado entra na equipe junto (26/12/2026).
      const naEquipe = dados?.pessoas.find((x) => x.id === pincel)?.contratos.includes(alvo.contrato);
      if (naEquipe || !contrato) void mudar(alvo, pincel);
      else {
        const paciente = dados?.pacientes.find((x) => x.contrato === alvo.contrato)?.paciente ?? 'este paciente';
        avisar(`${nome(pincel)} não está na equipe de ${primeiroNome(paciente)}. Ponha na equipe do paciente antes de escalar.`, 'erro');
      }
    } else setSel(alvo);
  };

  const pacientes = (dados?.pacientes ?? []).filter((p) => filtro === 'todos' || p.contrato === filtro);
  // Com um paciente escolhido, os números do topo são só dele (os conflitos continuam olhando a clínica toda).
  const resumo = contas ? resumirSemana(contas, filtro === 'todos' ? null : filtro) : null;
  const estreito = width < quebra.tablet;
  // Coluna da equipe presa na tela ao rolar (computador): cabe na janela menos a barra do topo (60) e as margens.
  const lateralPresa = !estreito;
  const alturaDaLateral = Math.max(360, height - 60 - 2 * esp[3]);

  const grade =!dados || !contas ? (
    <Cartao>
      <Esqueleto linhas={6} />
    </Cartao>
  ) : dados.pacientes.length === 0 ? (
    <Cartao>
      <EstadoVazio icone="relogio" titulo="Nenhum turno para escalar" texto="Os turnos aparecem aqui quando o plano de cuidados do paciente tem turnos ativos." />
    </Cartao>
  ) : (
    <View style={{ backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, overflow: 'hidden' }}>
      {pincel ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], padding: esp[3], backgroundColor: c.destaqueSuave, borderBottomWidth: 1, borderBottomColor: c.borda, flexWrap: 'wrap' }}>
          <Icone nome={pincel === BORRACHA ? 'borracha' : 'pessoas'} cor={c.destaque} />
          {pincel === BORRACHA ? (
            <Texto estilo={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontFamily: fonte.textoForte }}>{'Borracha. '}</Text>
              {`Clique nas vagas para apagar quem está escalado (${alcance === 'fixa' ? 'toda semana' : 'só no dia'}).`}
            </Texto>
          ) : (
            <Texto estilo={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontFamily: fonte.textoForte }}>{`Pincel: ${nome(pincel)}. `}</Text>
              {`Clique nas vagas para escalar (${alcance === 'fixa' ? 'toda semana' : 'só no dia'}).`}
            </Texto>
          )}
          <Botao titulo="Parar" variante="secundario" pequeno onPress={() => setPincel(null)} />
        </View>
      ) : null}
      {/* Rolagem para o lado só em tela estreita (celular/tablet); no computador a grade cabe. */}
      <ScrollView horizontal scrollEnabled={estreito} contentContainerStyle={{ flexGrow: 1, width: estreito ? undefined : '100%' }}>
        <View style={{ flex: 1, minWidth: LARGURA_TURNO + 7 * LARGURA_MIN_DIA }}>
          <LinhaDoCabecalho dias={dias} titulo={visao === 'paciente' ? 'Turno' : 'Cuidador'} />
          {visao === 'paciente'
            ? pacientes.map((p) => <BlocoDoPaciente key={p.contrato} p={p} dias={dias} hoje={dados.hoje} contas={contas} sel={sel} pincel={pincel} nome={nome} aoClicar={clicarVaga} />)
            : <PorCuidador dados={dados} contas={contas} dias={dias} filtro={filtro} contrato={contrato} sel={sel} aoClicar={clicarVaga} />}
        </View>
      </ScrollView>
      <Legenda />
    </View>
  );

  return (
    <View style={{ gap: esp[3] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[3], backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, padding: esp[3], zIndex: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
          <BotaoIcone icone="anterior" rotulo="Semana anterior" onPress={() => irParaSemana(semana - 1)} cor={c.texto} />
          <Text style={{ fontFamily: fonte.textoForte, fontSize: 14, color: c.texto, minWidth: 170, textAlign: 'center' }}>{rotuloDaSemana(dias)}</Text>
          <BotaoIcone icone="seta" rotulo="Próxima semana" onPress={() => irParaSemana(semana + 1)} cor={c.texto} />
          {semana !== 0 ? <Botao titulo="Esta semana" variante="discreto" pequeno onPress={() => irParaSemana(0)} /> : null}
        </View>
        {/* "Toda semana / Só neste dia" na barra do topo, para a equipe subir na coluna da direita (opção A, 22/12/2026). */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2], paddingLeft: estreito ? 0 : esp[3], borderLeftWidth: estreito ? 0 : 1, borderLeftColor: c.borda }}>
          <Texto suave pequeno>Ao escalar, vale para</Texto>
          <Filtros
            opcoes={[
              { rotulo: 'Toda semana', valor: 'fixa' },
              { rotulo: 'Só neste dia', valor: 'dia' },
            ]}
            valor={alcance}
            aoEscolher={setAlcance}
          />
          <Botao titulo={ajuda ? 'Fechar ajuda' : 'Como funciona?'} variante="discreto" pequeno onPress={() => setAjuda((a) => !a)} />
        </View>
        <View style={{ flex: 1 }} />
        {!contrato && dados && dados.pacientes.length > 1 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], zIndex: 10 }}>
            <Texto suave>Paciente</Texto>
            <SelecaoDigitavel
              rotulo="Paciente"
              opcoes={[{ rotulo: 'Todos os pacientes', valor: 'todos' }, ...dados.pacientes.map((p) => ({ rotulo: p.paciente, valor: p.contrato }))]}
              valor={filtro}
              aoEscolher={setFiltro}
            />
          </View>
        ) : null}
        <Filtros
          opcoes={[
            { rotulo: 'Por paciente', valor: 'paciente' },
            { rotulo: 'Por cuidador', valor: 'cuidador' },
          ]}
          valor={visao}
          aoEscolher={setVisao}
        />
      </View>

      {ajuda ? (
        <View style={{ backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, padding: esp[3], paddingHorizontal: esp[4], gap: esp[1] }}>
          <Texto suave pequeno>
            <Text style={{ fontFamily: fonte.textoForte }}>{'Toda semana: '}</Text>
            muda a escala fixa do dia clicado em diante e vale para este dia da semana nas próximas semanas. As semanas que já passaram ficam como estavam.
          </Texto>
          <Texto suave pequeno>
            <Text style={{ fontFamily: fonte.textoForte }}>{'Só neste dia: '}</Text>
            troca pontual (falta, folga, férias), vale só para a data clicada.
          </Texto>
          <Texto suave pequeno>
            <Text style={{ fontFamily: fonte.textoForte }}>{'Na grade: '}</Text>
            clique numa vaga para escalar ou trocar. Para escalar várias de uma vez, escolha um cuidador na lista da direita (pincel) e clique nas vagas. Para apagar várias, use a borracha.
          </Texto>
        </View>
      ) : null}

      {erro ? <Faixa tom="perigo" texto={erro} /> : null}

      {/* Os números da semana numa faixa fina, sem empurrar a grade e a equipe para baixo (opção A, 22/12/2026). */}
      {contas && resumo ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
          <Numero valor={resumo.semCuidador} rotulo={resumo.semCuidador === 1 ? 'vaga sem cuidador' : 'vagas sem cuidador'} tom={resumo.semCuidador ? 'perigo' : 'sucesso'} />
          <Numero valor={resumo.conflitos} rotulo={resumo.conflitos === 1 ? 'conflito de horário' : 'conflitos de horário'} tom={resumo.conflitos ? 'perigo' : 'sucesso'} />
          <Numero valor={resumo.trocas} rotulo={resumo.trocas === 1 ? 'troca nesta semana' : 'trocas nesta semana'} tom={resumo.trocas ? 'atencao' : undefined} />
          <Numero valor={filtro === 'todos' ? `${resumo.cuidadores} de ${dados?.pessoas.length ?? 0}` : resumo.cuidadores} rotulo={filtro === 'todos' ? 'cuidadores escalados' : resumo.cuidadores === 1 ? 'cuidador escalado' : 'cuidadores escalados'} />
        </View>
      ) : null}

      <View style={{ flexDirection: estreito ? 'column' : 'row', gap: esp[4], alignItems: estreito ? 'stretch' : 'flex-start' }}>
        <View style={{ flex: estreito ? undefined : 1, minWidth: 0 }}>{grade}</View>
        {/* No computador a coluna fica presa na tela ao rolar a grade, e a lista rola por dentro. */}
        <View style={[{ width: estreito ? undefined : 330 }, lateralPresa ? ({ position: 'sticky', top: esp[3], maxHeight: alturaDaLateral } as object) : null]}>
          {dados && contas && sel ? (
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} scrollEnabled={lateralPresa}>
              <PainelDaVaga dados={dados} contas={contas} sel={sel} soEquipe={!!contrato} alcance={alcance} ocupado={ocupado} nome={nome} semApp={semApp} aoFechar={() => setSel(null)} aoEscolher={(u) => void mudar(sel, u)} aoVoltar={() => void voltar(sel)} />
            </ScrollView>
          ) : dados && contas ? (
            <ListaDeCuidadores org={org} dados={dados} contas={contas} contrato={contrato} pincel={pincel} semApp={semApp} presa={lateralPresa} aoEscolher={(id) => (setPincel((p) => (p === id ? null : id)), setSel(null))} />
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Um número da semana em formato de etiqueta (vagas sem cuidador, conflitos, trocas, escalados). */
function Numero({ valor, rotulo, tom }: { valor: string | number; rotulo: string; tom?: 'perigo' | 'atencao' | 'sucesso' }) {
  const c = useCores();
  const cor = tom === 'perigo' ? c.perigo : tom === 'atencao' ? c.atencao : tom === 'sucesso' ? c.sucesso : c.texto;
  const fundo = tom === 'perigo' ? c.perigoSuave : tom === 'atencao' ? c.atencaoSuave : tom === 'sucesso' ? c.sucessoSuave : c.superficie;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[1], paddingVertical: 5, paddingHorizontal: 12, borderRadius: raio.total, borderWidth: 1, borderColor: tom ? fundo : c.borda, backgroundColor: fundo }}>
      <Text style={{ fontFamily: fonte.textoNegrito, fontSize: 14, color: cor }}>{valor}</Text>
      <Text style={{ fontFamily: fonte.textoMedio, fontSize: 13, color: tom ? cor : c.textoSuave }}>{rotulo}</Text>
    </View>
  );
}

function LinhaDoCabecalho({ dias, titulo }: { dias: string[]; titulo: string }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.superficie2, borderBottomWidth: 1, borderBottomColor: c.borda }}>
      <View style={{ width: LARGURA_TURNO, padding: esp[3] }}>
        <Texto suave pequeno peso="forte">
          {titulo}
        </Texto>
      </View>
      {dias.map((d) => (
        <View key={d} style={{ flex: 1, flexBasis: 0, minWidth: LARGURA_MIN_DIA, paddingVertical: esp[2], paddingHorizontal: esp[2], borderLeftWidth: 1, borderLeftColor: c.borda }}>
          <Texto pequeno peso="forte">
            {SIGLA[diaDaSemana(d)]}
          </Texto>
          <Texto pequeno suave>
            {ddmm(d)}
          </Texto>
        </View>
      ))}
    </View>
  );
}

function BlocoDoPaciente(props: {
  p: PacienteDaEscala;
  dias: string[];
  hoje: string;
  contas: ContasDaSemana;
  sel: Selecao | null;
  pincel: string | null;
  nome: (id: string) => string;
  aoClicar: (s: Selecao) => void;
}) {
  const c = useCores();
  const { p } = props;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: c.borda }}>
      <View style={{ paddingHorizontal: esp[3], paddingTop: esp[3], paddingBottom: esp[1] }}>
        <Text style={{ fontFamily: fonte.tituloMedio, fontSize: 14, color: c.texto }}>{p.paciente}</Text>
      </View>
      {p.turnos.map((t) => (
        <View key={t.registroId} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.superficie2 }}>
          <View style={{ width: LARGURA_TURNO, paddingVertical: esp[2], paddingHorizontal: esp[3] }}>
            <Texto peso="forte">{horarioDoTurno(t)}</Texto>
            <Texto suave pequeno>
              {t.qtdCuidadores > 1 ? `${t.qtdCuidadores} cuidadores` : '1 cuidador'}
            </Texto>
          </View>
          {props.dias.map((d) => {
            const vagas = props.contas.celulas.get(chaveDaCelula(p.contrato, t.registroId, d));
            return (
              <View key={d} style={{ flex: 1, flexBasis: 0, minWidth: LARGURA_MIN_DIA, padding: esp[1], gap: esp[1], borderLeftWidth: 1, borderLeftColor: c.superficie2 }}>
                {vagas ? (
                  vagas.map((v) => {
                    const alvo = { contrato: p.contrato, turnoId: t.registroId, dia: d, vaga: v.vaga };
                    const marcada = !!props.sel && props.sel.contrato === alvo.contrato && props.sel.turnoId === alvo.turnoId && props.sel.dia === d && props.sel.vaga === v.vaga;
                    return (
                      <BotaoDaVaga
                        key={v.vaga}
                        v={v}
                        marcada={marcada}
                        passado={d < props.hoje}
                        rotulo={v.usuarioId ? primeiroNome(props.nome(v.usuarioId)) : props.pincel && props.pincel !== BORRACHA ? `+ ${primeiroNome(props.nome(props.pincel))}` : '+ Escalar'}
                        descricao={`${horarioDoTurno(t)}, ${SIGLA[diaDaSemana(d)]} ${ddmm(d)}: ${v.usuarioId ? props.nome(v.usuarioId) : 'sem cuidador'}`}
                        aoClicar={() => props.aoClicar(alvo)}
                      />
                    );
                  })
                ) : (
                  <View style={{ minHeight: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fundo, borderRadius: raio.p }}>
                    <Texto suave pequeno>
                      sem turno
                    </Texto>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Uma vaga: azul (fixa), amarela (troca), vermelha tracejada (sem ninguém), borda vermelha (conflito). */
function BotaoDaVaga({ v, marcada, passado, rotulo, descricao, aoClicar, segundaLinha }: { v: Pick<CelulaDaVaga, 'usuarioId' | 'trocado' | 'conflito'>; marcada: boolean; passado?: boolean; rotulo: string; descricao: string; aoClicar: () => void; segundaLinha?: string }) {
  const c = useCores();
  const vazia = !v.usuarioId;
  const estilo = vazia
    ? { borderColor: c.perigo, borderStyle: 'dashed' as const, backgroundColor: c.perigoSuave, cor: c.perigo }
    : v.conflito
      ? { borderColor: c.perigo, borderStyle: 'solid' as const, backgroundColor: c.superficie, cor: c.perigo }
      : v.trocado
        ? { borderColor: c.atencao, borderStyle: 'solid' as const, backgroundColor: c.atencaoSuave, cor: c.texto }
        : { borderColor: c.destaqueSuave, borderStyle: 'solid' as const, backgroundColor: c.destaqueSuave, cor: c.texto };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={passado ? `${descricao} (dia que já passou)` : descricao}
      accessibilityState={{ disabled: !!passado }}
      disabled={passado}
      onPress={aoClicar}
      style={{
        opacity: passado ? 0.5 : 1,
        minHeight: 34,
        flexDirection: 'row',
        alignItems: 'center',
        gap: esp[1],
        paddingHorizontal: esp[2],
        paddingVertical: 5,
        borderRadius: raio.p,
        borderWidth: v.conflito ? 2 : 1,
        borderStyle: estilo.borderStyle,
        borderColor: estilo.borderColor,
        backgroundColor: estilo.backgroundColor,
        outlineStyle: marcada ? 'solid' : undefined,
        outlineWidth: marcada ? 2 : 0,
        outlineColor: c.destaque,
      } as object}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonte.textoMedio, fontSize: 12, color: estilo.cor }}>
          {rotulo}
        </Text>
        {segundaLinha ? (
          <Text numberOfLines={1} style={{ fontFamily: fonte.texto, fontSize: 11, color: c.textoSuave }}>
            {segundaLinha}
          </Text>
        ) : null}
      </View>
      {v.conflito ? <Icone nome="alerta" cor={c.perigo} tamanho={13} /> : v.trocado ? <Text style={{ fontFamily: fonte.textoForte, fontSize: 10, color: c.atencao }}>troca</Text> : null}
    </Pressable>
  );
}

function PorCuidador(props: {
  dados: DadosDaEscala;
  contas: ContasDaSemana;
  dias: string[];
  filtro: string;
  /** Aba Escala de um paciente: só os cuidadores da equipe dele (26/12/2026). */
  contrato?: string;
  sel: Selecao | null;
  aoClicar: (s: Selecao) => void;
}) {
  const c = useCores();
  const { contrato } = props;
  const ids = contrato
    ? [...new Set([...props.dados.pessoas.filter((p) => p.contratos.includes(contrato)).map((p) => p.id), ...props.contas.ocupacoes.filter((o) => o.contrato === contrato).map((o) => o.usuarioId)])]
    : [...new Set([...props.dados.pessoas.map((p) => p.id), ...props.contas.ocupacoes.map((o) => o.usuarioId)])];
  if (contrato && ids.length === 0) {
    return (
      <View style={{ padding: esp[4], borderTopWidth: 1, borderTopColor: c.borda }}>
        <Texto suave>Nenhum cuidador na equipe deste paciente. Ponha os cuidadores na aba Equipe.</Texto>
      </View>
    );
  }
  return (
    <>
      {ids.map((id) => {
        const h = props.contas.horas.get(id) ?? 0;
        const saiu = !props.dados.pessoas.some((p) => p.id === id);
        return (
          <View key={id} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.borda }}>
            <View style={{ width: LARGURA_TURNO, paddingVertical: esp[2], paddingHorizontal: esp[3], gap: 2 }}>
              <Texto peso="forte">{props.dados.nomes.get(id) ?? '(sem nome)'}</Texto>
              <Texto pequeno cor={saiu ? c.perigo : h > HORAS_NA_SEMANA ? c.atencao : c.textoSuave} peso={h > HORAS_NA_SEMANA || saiu ? 'forte' : 'normal'}>
                {saiu ? 'saiu da clínica' : `${formatarHoras(h)} na semana`}
              </Texto>
            </View>
            {props.dias.map((d) => {
              const itens = props.contas.ocupacoes
                .filter((o) => o.usuarioId === id && o.dia === d && (props.filtro === 'todos' || o.contrato === props.filtro))
                .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
              return (
                <View key={d} style={{ flex: 1, flexBasis: 0, minWidth: LARGURA_MIN_DIA, padding: esp[1], gap: esp[1], borderLeftWidth: 1, borderLeftColor: c.superficie2 }}>
                  {itens.length === 0 ? (
                    <View style={{ minHeight: 34, alignItems: 'center', justifyContent: 'center' }}>
                      <Texto suave pequeno>
                        folga
                      </Texto>
                    </View>
                  ) : (
                    itens.map((o) => {
                      const v = props.contas.celulas.get(chaveDaCelula(o.contrato, o.turno.registroId, o.dia))?.[o.vaga - 1];
                      const alvo = { contrato: o.contrato, turnoId: o.turno.registroId, dia: o.dia, vaga: o.vaga };
                      const marcada = !!props.sel && props.sel.contrato === alvo.contrato && props.sel.turnoId === alvo.turnoId && props.sel.dia === alvo.dia && props.sel.vaga === alvo.vaga;
                      return (
                        <BotaoDaVaga
                          key={`${o.contrato}|${o.turno.registroId}|${o.vaga}`}
                          v={{ usuarioId: id, trocado: !!v?.trocado, conflito: v?.conflito ?? null }}
                          marcada={marcada}
                          passado={o.dia < props.dados.hoje}
                          rotulo={primeiroNome(o.paciente)}
                          segundaLinha={horarioCurto(o.turno)}
                          descricao={`${o.paciente}, ${horarioDoTurno(o.turno)}, ${ddmm(o.dia)}`}
                          aoClicar={() => props.aoClicar(alvo)}
                        />
                      );
                    })
                  )}
                </View>
              );
            })}
          </View>
        );
      })}
    </>
  );
}

function Legenda() {
  const c = useCores();
  const itens = [
    { texto: 'Escala fixa', fundo: c.destaqueSuave, borda: c.destaqueSuave, tipo: 'solid' },
    { texto: 'Troca só neste dia', fundo: c.atencaoSuave, borda: c.atencao, tipo: 'solid' },
    { texto: 'Sem cuidador', fundo: c.perigoSuave, borda: c.perigo, tipo: 'dashed' },
    { texto: 'Conflito de horário', fundo: c.superficie, borda: c.perigo, tipo: 'solid' },
  ] as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4], padding: esp[3], borderTopWidth: 1, borderTopColor: c.borda }}>
      {itens.map((i) => (
        <View key={i.texto} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
          <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: i.fundo, borderWidth: i.texto === 'Conflito de horário' ? 2 : 1, borderColor: i.borda, borderStyle: i.tipo }} />
          <Texto suave pequeno>
            {i.texto}
          </Texto>
        </View>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
        <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: c.destaqueSuave, opacity: 0.5 }} />
        <Texto suave pequeno>
          Dia que já passou (fica como estava)
        </Texto>
      </View>
    </View>
  );
}

/** A vaga clicada: quem está nela, conflito e a lista de quem pode entrar. */
function PainelDaVaga(props: {
  dados: DadosDaEscala;
  contas: ContasDaSemana;
  sel: Selecao;
  /** Aba Escala de um paciente: só quem já está na equipe dele. */
  soEquipe: boolean;
  alcance: Alcance;
  ocupado: boolean;
  nome: (id: string) => string;
  aoFechar: () => void;
  aoEscolher: (usuario: string | null) => void;
  /** Quem ainda não usa o app (não recebe o aviso da escala). */
  semApp: Set<string>;
  aoVoltar: () => void;
}) {
  const c = useCores();
  const { sel, dados } = props;
  const p = dados.pacientes.find((x) => x.contrato === sel.contrato);
  const t: TurnoDoPlano | undefined = p?.turnos.find((x) => x.registroId === sel.turnoId);
  const vagas = props.contas.celulas.get(chaveDaCelula(sel.contrato, sel.turnoId, sel.dia));
  const v = vagas?.[sel.vaga - 1];
  if (!p || !t || !v) return null;
  const janela = turnoNoDia(baseDoTurno(t), sel.dia);
  const nomeDoDia = NOMES_DIAS[diaDaSemana(sel.dia)];
  const temTroca = !!vagas?.some((x) => x.temTroca);

  // Aba Escala do paciente: só quem já está na equipe dele. Menu Escalas: também os de fora,
  // que entram na equipe ao ser escalados (pedido do Everson em 26/12/2026).
  const daEquipe = dados.pessoas.filter((x) => x.contratos.includes(sel.contrato));
  const candidatos = (props.soEquipe ? daEquipe : dados.pessoas)
    .filter((x) => x.id !== v.usuarioId)
    .map((x) => {
      const naEquipe = x.contratos.includes(sel.contrato);
      const outro = ocupadoEm(props.contas, x.id, janela.inicio, janela.fim, sel);
      const h = props.contas.horas.get(x.id) ?? 0;
      const bloqueado = !naEquipe && !dados.podePorNaEquipe;
      const sub = outro
        ? `Ocupado: ${primeiroNome(outro.paciente)}, ${horarioDoTurno(outro.turno)}`
        : !naEquipe
          ? bloqueado
            ? 'Fora da equipe deste paciente: só o responsável técnico escala'
            : 'Fora da equipe deste paciente: entra ao escalar'
          : `Livre · ${formatarHoras(h)} na semana`;
      const cor = outro ? c.perigo : !naEquipe ? c.atencao : c.sucesso;
      return { ...x, sub, cor, bloqueado, ordem: (outro ? 2 : naEquipe ? 0 : 1) * 1000 + h };
    })
    .sort((a, b) => a.ordem - b.ordem);

  const atual = v.usuarioId
    ? `${props.nome(v.usuarioId)} ${v.trocado ? '(troca só neste dia)' : `(escala fixa de ${nomeDoDia.toLowerCase()})`}`
    : 'Ninguém escalado nesta vaga';
  const corAtual = !v.usuarioId ? { fundo: c.perigoSuave, texto: c.perigo } : v.trocado ? { fundo: c.atencaoSuave, texto: c.atencao } : { fundo: c.destaqueSuave, texto: c.texto };

  return (
    <Cartao gap={esp[3]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: esp[2] }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonte.tituloMedio, fontSize: 15, color: c.texto }}>{p.paciente}</Text>
          <Texto suave pequeno>{`${horarioDoTurno(t)}${t.qtdCuidadores > 1 ? ` · vaga ${sel.vaga} de ${t.qtdCuidadores}` : ''}`}</Texto>
          <Texto suave pequeno>{`${nomeDoDia}, ${ddmm(sel.dia)}`}</Texto>
        </View>
        <BotaoIcone icone="fechar" rotulo="Fechar" dica="esquerda" onPress={props.aoFechar} />
      </View>
      <View style={{ backgroundColor: corAtual.fundo, borderRadius: raio.m, paddingVertical: esp[2], paddingHorizontal: esp[3] }}>
        <Text style={{ fontFamily: fonte.textoForte, fontSize: 13, color: corAtual.texto }}>{atual}</Text>
      </View>
      {v.conflito && v.usuarioId ? (
        <Faixa tom="perigo" texto={`Conflito: ${primeiroNome(props.nome(v.usuarioId))} também está em ${primeiroNome(v.conflito.paciente)}, ${horarioDoTurno(v.conflito.turno)}.`} />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
        {v.usuarioId ? (
          <Botao titulo={props.alcance === 'fixa' ? 'Tirar da escala fixa' : 'Tirar só neste dia'} variante="secundario" pequeno ocupado={props.ocupado} onPress={() => props.aoEscolher(null)} />
        ) : null}
        {temTroca ? <Botao titulo="Voltar à escala fixa" variante="discreto" pequeno desabilitado={props.ocupado} onPress={props.aoVoltar} /> : null}
      </View>
      <Texto suave pequeno peso="forte">
        {`${v.usuarioId ? 'Trocar por' : 'Escalar'} (${props.alcance === 'fixa' ? `toda ${nomeDoDia.toLowerCase()} a partir de ${ddmm(sel.dia)}` : `só em ${ddmm(sel.dia)}`})`}
      </Texto>
      {candidatos.length === 0 ? (
        <Texto suave>
          {!props.soEquipe
            ? 'Nenhum outro cuidador ativo na clínica. Cadastre em Equipe.'
            : daEquipe.length === 0
              ? 'Nenhum cuidador na equipe deste paciente. Ponha os cuidadores na aba Equipe do paciente para escalar.'
              : 'Ninguém mais da equipe deste paciente para esta vaga. Para escalar outra pessoa, ponha na aba Equipe do paciente.'}
        </Texto>
      ) : (
        <View style={{ gap: 2 }}>
          {candidatos.map((k) => (
            <Pressable
              key={k.id}
              accessibilityRole="button"
              accessibilityState={{ disabled: k.bloqueado || props.ocupado }}
              disabled={k.bloqueado || props.ocupado}
              onPress={() => props.aoEscolher(k.id)}
              style={(s) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: esp[3],
                padding: esp[2],
                borderRadius: raio.m,
                minHeight: 44,
                opacity: k.bloqueado ? 0.6 : 1,
                backgroundColor: (s as { hovered?: boolean }).hovered && !k.bloqueado ? c.superficie2 : 'transparent',
              })}>
              <Avatar nome={k.nome} tamanho={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Texto peso="forte">{k.nome}</Texto>
                <Texto pequeno cor={k.cor}>
                  {k.sub}
                </Texto>
              </View>
              {props.semApp.has(k.id) ? <Etiqueta texto="sem app" tom="neutra" icone={null} pequena /> : null}
            </Pressable>
          ))}
        </View>
      )}
    </Cartao>
  );
}

/**
 * Sem vaga escolhida: os cuidadores da clínica com as horas da semana; clicar liga o pincel.
 * Opção A (22/12/2026): título, pesquisa e borracha numa linha só no alto, linhas mais baixas e,
 * no computador (`presa`), a lista rola por dentro da coluna presa na tela.
 */
function ListaDeCuidadores({
  org,
  dados,
  contas,
  contrato,
  pincel,
  semApp,
  presa,
  aoEscolher,
}: {
  org: string;
  dados: DadosDaEscala;
  contas: ContasDaSemana;
  contrato?: string;
  pincel: string | null;
  semApp: Set<string>;
  presa: boolean;
  aoEscolher: (id: string) => void;
}) {
  const c = useCores();
  const [busca, setBusca] = useState('');
  // Nome: filtra na tela. CPF: o servidor diz quem tem o CPF (igual à Equipe).
  const peloCpf = useBuscaPorCpf(org, busca);
  const nomes = new Map(dados.pacientes.map((p) => [p.contrato, primeiroNome(p.paciente)]));
  const termo = normalizar(busca);
  // Na aba Escala de um paciente, só a equipe dele (26/12/2026); no menu Escalas, todos os cuidadores.
  const pessoas = contrato ? dados.pessoas.filter((k) => k.contratos.includes(contrato)) : dados.pessoas;
  const ordenadas = pessoas;
  const lista = !termo
    ? ordenadas
    : peloCpf.ehCpf
      ? ordenadas.filter((k) => !!peloCpf.achados && peloCpf.achados.usuarios.includes(k.id))
      : ordenadas.filter((k) => normalizar(k.nome).includes(termo));
  const semResultado = !!termo && lista.length === 0 && (!peloCpf.ehCpf || !!peloCpf.achados);
  const borracha = pincel === BORRACHA;
  const total = pessoas.length;

  const linhas = (
    <>
      {semResultado ? (
        <View style={{ padding: esp[2] }}>
          <Texto suave pequeno>{peloCpf.ehCpf ? 'Nenhum cuidador da clínica com este CPF.' : `Nenhum cuidador com "${busca.trim()}".`}</Texto>
        </View>
      ) : null}
      {lista.map((k) => {
        const h = contas.horas.get(k.id) ?? 0;
        const ativo = pincel === k.id;
        const pacientes = k.contratos.map((ct) => nomes.get(ct)).filter(Boolean).join(', ');
        return (
          <Pressable
            key={k.id}
            accessibilityRole="button"
            accessibilityState={{ selected: ativo }}
            accessibilityLabel={`${ativo ? 'Parar pincel' : 'Usar pincel'}: ${k.nome}`}
            onPress={() => aoEscolher(k.id)}
            style={(s) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: esp[2] + 2,
              paddingVertical: esp[1],
              paddingHorizontal: esp[2],
              borderRadius: raio.m,
              minHeight: 40,
              borderWidth: 2,
              borderColor: ativo ? c.destaque : 'transparent',
              backgroundColor: ativo ? c.destaqueSuave : (s as { hovered?: boolean }).hovered ? c.superficie2 : 'transparent',
            })}>
            <Avatar nome={k.nome} tamanho={28} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto peso="forte" linhas={1}>
                {k.nome}
              </Texto>
              <Texto suave pequeno linhas={1}>
                {pacientes || 'Sem paciente ainda'}
              </Texto>
            </View>
            {semApp.has(k.id) ? <Etiqueta texto="sem app" tom="neutra" icone={null} pequena /> : null}
            <Texto pequeno peso="forte" cor={h > HORAS_NA_SEMANA ? c.atencao : c.textoSuave}>
              {formatarHoras(h)}
            </Texto>
          </Pressable>
        );
      })}
    </>
  );

  return (
    <View style={{ flexShrink: 1, minHeight: 0, backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, overflow: 'hidden' }}>
      <View style={{ padding: esp[3], paddingBottom: esp[2], gap: esp[2], borderBottomWidth: total ? 1 : 0, borderBottomColor: c.superficie2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: esp[2] }}>
          <Text style={{ fontFamily: fonte.tituloMedio, fontSize: 15, color: c.texto }}>{contrato ? 'Cuidadores da equipe' : 'Cuidadores da clínica'}</Text>
          {total ? <Texto suave pequeno>{total === 1 ? '1 cuidador' : `${total} cuidadores`}</Texto> : null}
        </View>
        {total === 0 ? (
          <Texto suave>{contrato ? 'Nenhum cuidador na equipe deste paciente. Ponha os cuidadores na aba Equipe.' : 'Nenhum cuidador ativo na clínica. Cadastre em Equipe.'}</Texto>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: esp[2] }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Campo
                  icone="busca"
                  placeholder="Nome ou CPF"
                  accessibilityLabel="Pesquisar cuidador pelo nome ou CPF"
                  value={busca}
                  onChangeText={setBusca}
                  ajuda={peloCpf.carregando ? 'Buscando o CPF...' : (peloCpf.aviso ?? undefined)}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: borracha }}
                accessibilityLabel={borracha ? 'Parar borracha' : 'Usar borracha: apagar vagas'}
                onPress={() => aoEscolher(BORRACHA)}
                style={(s) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: esp[1] + 2,
                  height: 40,
                  paddingHorizontal: esp[2] + 2,
                  borderRadius: raio.m,
                  borderWidth: borracha ? 2 : 1,
                  borderStyle: borracha ? 'solid' : 'dashed',
                  borderColor: borracha ? c.destaque : c.borda,
                  backgroundColor: borracha ? c.destaqueSuave : (s as { hovered?: boolean }).hovered ? c.superficie2 : 'transparent',
                })}>
                <Icone nome="borracha" cor={borracha ? c.destaque : c.textoSuave} tamanho={16} />
                <Texto pequeno peso="forte" cor={borracha ? c.destaque : c.textoSuave}>
                  Borracha
                </Texto>
              </Pressable>
            </View>
            <Texto suave pequeno linhas={1}>
              {borracha ? 'Clique nas vagas para apagar.' : 'Escolha alguém e clique nas vagas para escalar.'}
            </Texto>
          </>
        )}
      </View>
      {total === 0 ? null : presa ? (
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: esp[1] + 2, gap: 2 }}>
          {linhas}
        </ScrollView>
      ) : (
        <View style={{ padding: esp[1] + 2, gap: 2 }}>{linhas}</View>
      )}
    </View>
  );
}
