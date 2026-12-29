/**
 * visitas.tsx — menu Visitas de supervisão: a agenda completa de visitas da
 * clínica (pedido do Everson em 29/12/2026; migração 20270326120000 do
 * Cuidado em Dia).
 *
 * - Números do topo: atrasadas, nesta semana (até sábado; a semana começa no domingo), as próximas em
 *   dia e as feitas neste mês. Filtros com as mesmas contas.
 * - A lista: as visitas agendadas (de contratos em andamento) e as feitas nos
 *   últimos 90 dias. Clicar abre a visita: agendada → mudar data e quem visita
 *   (e cancelar, se for extra); feita → tudo o que foi registrado.
 * - Calendário (padrão) ou lista (29/12/2026). No calendário: as agendadas, as
 *   feitas e as próximas previstas pela regra de cada paciente (tracejadas).
 * - "Agendar visita" marca uma visita só (extra) ou visitas recorrentes (datas
 *   fixas, toda semana, a cada 2 semanas, todo mês ou a cada N dias, com fim
 *   opcional). A recorrência é a regra de visitas periódicas do paciente: grava
 *   no plano de cuidados dele e substitui a regra anterior (uma só por paciente).
 *   Os pacientes ainda sem regra aparecem embaixo.
 * RT e administrativo veem a clínica toda; o coordenador de cuidados vê as
 * visitas que faz e as dos pacientes da equipe dele. Quem visita só vê o
 * paciente no app a partir do dia marcado.
 */
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Pagina } from '@/componentes/ui/pagina';
import { SelecaoDigitavel } from '@/componentes/ui/selecao-digitavel';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import { CalendarioDoMes, gradeDoMes, type ItemDoCalendario } from '@/componentes/visitas/calendario';
import { DetalheDaVisita } from '@/componentes/visitas/detalhe-da-visita';
import { CamposDaRepeticao, regraDaEscolha, type EscolhaDeRepeticao } from '@/componentes/visitas/repeticao';
import { dataHora } from '@/regras/chat/pdf';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  agendaDeVisitas,
  agendarVisita,
  cancelarVisita,
  dataBr,
  diaEmBrasilia,
  diasEntre,
  isoDeDataBr,
  nomeDaFrequencia,
  reagendarVisita,
  sabadoDaSemana,
  salvarRegraDaVisita,
  somarDias,
  type Agenda,
  type PessoaQueVisita,
  type VisitaDaAgenda,
  type VisitaPrevista,
} from '@/servidor/visitas';
import { ComClinica } from '@/sessao/guarda';
import { esp, type Tom } from '@/tema/tokens';

type Grupo = 'atrasada' | 'hoje' | 'semana' | 'proxima' | 'feita' | 'cancelada';
type Filtro = 'todas' | 'atrasada' | 'semana' | 'proxima' | 'feita' | 'cancelada';

function grupoDa(v: VisitaDaAgenda, hoje: string): Grupo {
  if (v.situacao === 'feita') return 'feita';
  if (v.situacao === 'cancelada') return 'cancelada';
  if (v.dataPrevista < hoje) return 'atrasada';
  if (v.dataPrevista === hoje) return 'hoje';
  return v.dataPrevista <= sabadoDaSemana(hoje) ? 'semana' : 'proxima';
}

function situacao(v: VisitaDaAgenda, hoje: string): { texto: string; tom: Tom } {
  const g = grupoDa(v, hoje);
  const rascunho = v.rascunho ? ' · começada' : '';
  if (g === 'atrasada') {
    const n = diasEntre(v.dataPrevista, hoje);
    return { texto: `Atrasada há ${n} ${n === 1 ? 'dia' : 'dias'}${rascunho}`, tom: 'perigo' };
  }
  if (g === 'hoje') return { texto: `Hoje${rascunho}`, tom: 'atencao' };
  if (g === 'semana') return { texto: 'Nesta semana', tom: 'info' };
  if (g === 'proxima') return { texto: 'Em dia', tom: 'sucesso' };
  if (g === 'feita') return { texto: v.orientacoesAbertas ? `Feita · ${v.orientacoesAbertas} orientação${v.orientacoesAbertas > 1 ? 'ões' : ''} em aberto` : 'Feita · resumo enviado', tom: 'sucesso' };
  return { texto: 'Cancelada', tom: 'neutra' };
}

const curta = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—');

/** Agendar visita extra ou mudar uma agendada. */
function GavetaDeAgendar({
  agenda,
  visita,
  dataInicial,
  aoFechar,
  aoMudar,
}: {
  agenda: Agenda;
  visita: VisitaDaAgenda | null;
  dataInicial?: string;
  aoFechar: () => void;
  aoMudar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const [contrato, setContrato] = useState(visita?.contrato ?? agenda.pacientes[0]?.contrato ?? '');
  const [data, setData] = useState(dataBr(visita?.dataPrevista ?? dataInicial ?? agenda.hoje));
  const [repeticao, setRepeticao] = useState<EscolhaDeRepeticao>({ repetir: 'nao', dias: '10', fim: '' });
  const paciente = agenda.pacientes.find((p) => p.contrato === contrato) ?? null;
  // Visita recorrente: grava a regra no plano do paciente (só quem muda o plano).
  const recorrente = !visita && repeticao.repetir !== 'nao' && !!paciente?.podeMudar;
  const [quem, setQuem] = useState(visita?.visitanteId ?? agenda.visitantes[0]?.id ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pode = !visita || visita.podeAgendar;

  async function fazer(acao: () => Promise<void>, aviso: string) {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
      avisar(aviso);
      await aoMudar();
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const salvar = () => {
    const iso = isoDeDataBr(data);
    if (!iso) return setErro('Data inválida (DD/MM/AAAA).');
    if (!quem) return setErro('Escolha quem visita.');
    if (visita) return void fazer(() => reagendarVisita(visita.id, iso, quem), 'Visita atualizada.');
    if (!contrato) return setErro('Escolha o paciente.');
    if (recorrente) {
      const r = regraDaEscolha(repeticao, 'datas_fixas');
      if (r && 'erro' in r) return setErro(r.erro);
      if (r)
        return void fazer(
          () => salvarRegraDaVisita(contrato, { modo: 'datas_fixas', regra: r.regra, frequenciaDias: r.frequenciaDias, visitante: quem, inicio: iso, fim: r.fim }).then(() => undefined),
          'Visitas recorrentes agendadas.'
        );
    }
    void fazer(() => agendarVisita(contrato, iso, quem), 'Visita agendada.');
  };

  const opcoesDeQuem = (l: PessoaQueVisita[]) => l.map((p) => ({ rotulo: `${p.nome} · ${p.funcao}`, valor: p.id }));
  return (
    <Gaveta
      aberta
      titulo={visita ? `Visita de ${visita.paciente}` : 'Agendar visita'}
      subtitulo={visita ? (visita.tipo === 'extra' ? 'Visita extra' : `Visita periódica · ${visita.regraTexto || nomeDaFrequencia(visita.frequenciaDias)}`) : 'Uma visita só ou visitas recorrentes'}
      aoFechar={aoFechar}
      rodape={
        pode ? (
          <>
            {visita?.tipo === 'extra' ? (
              <Botao titulo="Cancelar visita" variante="discreto" desabilitado={ocupado} onPress={() => void fazer(() => cancelarVisita(visita.id), 'Visita cancelada.')} />
            ) : null}
            <Botao titulo={visita ? 'Salvar' : 'Agendar'} ocupado={ocupado} onPress={salvar} />
          </>
        ) : undefined
      }>
      {!pode ? <Faixa tom="info" texto="Quem muda esta visita é o responsável técnico, o administrativo ou um coordenador de cuidados da equipe do paciente." /> : null}
      {!visita ? (
        <View style={{ gap: esp[1] + 2, zIndex: 3 }}>
          <Texto peso="forte" pequeno>
            Paciente
          </Texto>
          <SelecaoDigitavel
            rotulo="Paciente"
            opcoes={agenda.pacientes.map((p) => ({ rotulo: p.numero ? `${p.paciente} · Nº ${String(p.numero).padStart(4, '0')}` : p.paciente, valor: p.contrato }))}
            valor={contrato}
            aoEscolher={setContrato}
            largura={400}
          />
        </View>
      ) : null}
      <View style={{ width: 180 }}>
        <Campo rotulo={recorrente ? 'Primeira visita' : 'Data da visita'} mascara="data" placeholder="DD/MM/AAAA" value={data} onChangeText={setData} editable={pode} />
      </View>
      {!visita && paciente ? (
        paciente.podeMudar ? (
          <>
            <CamposDaRepeticao valor={repeticao} aoMudar={setRepeticao} modo="datas_fixas" comNao />
            {recorrente && paciente.regra ? (
              <Faixa tom="atencao" texto={`Isto substitui a regra que ${paciente.paciente} tem hoje: ${paciente.regra}. Cada paciente tem uma regra só.`} />
            ) : null}
          </>
        ) : (
          <Texto suave pequeno>
            Visita recorrente: só o responsável técnico ou um coordenador de cuidados da equipe do paciente marca. Aqui dá para marcar uma visita só.
          </Texto>
        )
      ) : null}
      <View style={{ gap: esp[1] + 2, zIndex: 2 }}>
        <Texto peso="forte" pequeno>
          Quem visita
        </Texto>
        <SelecaoDigitavel rotulo="Quem visita" opcoes={opcoesDeQuem(agenda.visitantes)} valor={quem} aoEscolher={setQuem} largura={400} />
      </View>
      {visita?.rascunho ? (
        <Faixa tom="atencao" texto="A visita já foi começada no app. Se trocar quem visita, o que foi preenchido até agora se perde." />
      ) : null}
      <Texto suave pequeno>
        Quem visita só vê o paciente no Cuidado em Dia a partir do dia marcado, como o cuidador na escala. A visita fica atrasada quando passa da data sem registro.
      </Texto>
      {visita ? (
        <Botao
          titulo="Abrir o plano de cuidados do paciente"
          variante="discreto"
          pequeno
          icone="paciente"
          onPress={() => {
            aoFechar();
            router.push({ pathname: '/pacientes/[contrato]', params: { contrato: visita.contrato, aba: 'plano' } } as unknown as Href);
          }}
        />
      ) : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Gaveta>
  );
}

function AgendaDeVisitas({ clinica, agendando, setAgendando }: { clinica: MinhaClinica; agendando: boolean; setAgendando: (v: boolean) => void }) {
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [aberta, setAberta] = useState<VisitaDaAgenda | null>(null);
  const [vista, setVista] = useState<'calendario' | 'lista'>('calendario');
  const [mesVisto, setMesVisto] = useState(() => diaEmBrasilia(new Date().toISOString()).slice(0, 7));
  const [prevista, setPrevista] = useState<VisitaPrevista | null>(null);
  const [diaAberto, setDiaAberto] = useState<{ data: string; itens: ItemDoCalendario[] } | null>(null);
  const [dataParaAgendar, setDataParaAgendar] = useState<string | undefined>(undefined);

  // Período lido: as feitas dos últimos 90 dias (lista e números) e o mês do calendário.
  const carregar = useCallback(async () => {
    const hoje = diaEmBrasilia(new Date().toISOString());
    const grade = gradeDoMes(mesVisto);
    let de = grade.de < somarDias(hoje, -90) ? grade.de : somarDias(hoje, -90);
    let ate = grade.ate > hoje ? grade.ate : hoje;
    if (diasEntre(de, ate) > 400) [de, ate] = [grade.de, grade.ate];
    try {
      setAgenda(await agendaDeVisitas(clinica.id, de, ate));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [clinica.id, mesVisto]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  if (!agenda) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}</Cartao>;

  const hoje = agenda.hoje || diaEmBrasilia(new Date().toISOString());
  const sabado = sabadoDaSemana(hoje);
  const grupos = agenda.visitas.map((v) => grupoDa(v, hoje));
  const conta = (...g: Grupo[]) => grupos.filter((x) => g.includes(x)).length;
  const mes = hoje.slice(0, 7);
  const feitasNoMes = agenda.visitas.filter((v) => v.situacao === 'feita' && v.feitaEm && diaEmBrasilia(v.feitaEm).startsWith(mes)).length;
  const NOMES_DOS_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  const doFiltro = (v: VisitaDaAgenda, i: number) => {
    const g = grupos[i];
    if (filtro === 'todas') return g !== 'cancelada';
    if (filtro === 'semana') return g === 'hoje' || g === 'semana';
    return g === filtro;
  };
  const linhas = agenda.visitas
    .map((v, i) => ({ v, mostrar: doFiltro(v, i) }))
    .filter((x) => x.mostrar)
    .map((x) => x.v)
    // Agendadas pela data; as feitas, da mais recente para a mais antiga, depois das agendadas.
    .sort((a, b) =>
      a.situacao === 'agendada' && b.situacao === 'agendada'
        ? a.dataPrevista.localeCompare(b.dataPrevista)
        : a.situacao === 'agendada'
          ? -1
          : b.situacao === 'agendada'
            ? 1
            : (b.feitaEm ?? b.dataPrevista).localeCompare(a.feitaEm ?? a.dataPrevista)
    );

  const verNaLista = (f: Filtro) => {
    setFiltro(f);
    setVista('lista');
  };

  // O calendário: agendadas (na data marcada), feitas (no dia em que foram feitas) e as previstas pela regra.
  const itensDoCalendario: ItemDoCalendario[] = [
    ...agenda.visitas
      .filter((v) => v.situacao !== 'cancelada')
      .map((v) => {
        const s = situacao(v, hoje);
        return {
          chave: v.id,
          data: v.situacao === 'feita' && v.feitaEm ? diaEmBrasilia(v.feitaEm) : v.dataPrevista,
          texto: v.paciente,
          detalhe: `${s.texto}${v.visitante ? ` · ${v.situacao === 'feita' ? v.feitaPor || v.visitante : v.visitante}` : ''}`,
          tom: s.tom,
          aoAbrir: () => setAberta(v),
        };
      }),
    ...agenda.previstas.map((x) => ({
      chave: `${x.contrato}-${x.data}`,
      data: x.data,
      texto: x.paciente,
      detalhe: `Prevista · ${x.regra}`,
      tom: 'neutra' as Tom,
      prevista: true,
      aoAbrir: () => setPrevista(x),
    })),
  ];

  const opcoes: { rotulo: string; valor: Filtro; contagem?: number }[] = [
    { rotulo: 'Todas', valor: 'todas', contagem: grupos.filter((g) => g !== 'cancelada').length },
    { rotulo: 'Atrasadas', valor: 'atrasada', contagem: conta('atrasada') },
    { rotulo: 'Nesta semana', valor: 'semana', contagem: conta('hoje', 'semana') },
    { rotulo: 'Próximas', valor: 'proxima', contagem: conta('proxima') },
    { rotulo: 'Feitas', valor: 'feita', contagem: conta('feita') },
  ];
  if (conta('cancelada')) opcoes.push({ rotulo: 'Canceladas', valor: 'cancelada', contagem: conta('cancelada') });

  return (
    <View style={{ gap: esp[4] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3] }}>
        <Indicador icone="alerta" rotulo="Atrasadas" valor={conta('atrasada')} detalhe="passaram da data marcada" tom={conta('atrasada') ? 'perigo' : undefined} onPress={() => verNaLista('atrasada')} />
        <Indicador icone="calendario" rotulo="Nesta semana" valor={conta('hoje', 'semana')} detalhe={`até sábado, ${curta(sabado)}`} tom={conta('hoje') ? 'atencao' : undefined} onPress={() => verNaLista('semana')} />
        <Indicador icone="relogio" rotulo="Em dia" valor={conta('proxima')} detalhe="próxima depois desta semana" onPress={() => verNaLista('proxima')} />
        <Indicador
          icone="ok"
          rotulo={`Feitas em ${NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1]}`}
          valor={feitasNoMes}
          detalhe={`${feitasNoMes} ${feitasNoMes === 1 ? 'resumo enviado' : 'resumos enviados'} às famílias`}
          tom={feitasNoMes ? 'sucesso' : undefined}
          onPress={() => verNaLista('feita')}
        />
      </View>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Filtros<'calendario' | 'lista'>
        opcoes={[
          { rotulo: 'Calendário', valor: 'calendario' },
          { rotulo: 'Lista', valor: 'lista' },
        ]}
        valor={vista}
        aoEscolher={setVista}
      />
      {vista === 'calendario' ? (
        <>
          <CalendarioDoMes
            mes={mesVisto}
            hoje={hoje}
            itens={itensDoCalendario}
            aoMudarMes={setMesVisto}
            aoEscolherDia={
              agenda.pacientes.length
                ? (d) => {
                    setDataParaAgendar(d);
                    setAgendando(true);
                  }
                : undefined
            }
            aoVerDia={(data, itens) => setDiaAberto({ data, itens })}
          />
          <Texto suave pequeno>
            Borda tracejada: visita prevista pela regra do paciente; ela é agendada quando a anterior for feita. Clique num dia livre para agendar.
          </Texto>
        </>
      ) : null}
      {vista === 'lista' ? <Filtros opcoes={opcoes} valor={filtro} aoEscolher={setFiltro} /> : null}
      {vista === 'lista' ? (
      <Cartao semRespiro gap={esp[2]}>
        {linhas.length ? (
          <Tabela
            linhas={linhas}
            chave={(v) => v.id}
            aoEscolher={setAberta}
            colunas={[
              {
                titulo: 'Paciente',
                peso: 2,
                celula: (v) => (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2] }}>
                    <Texto peso="medio">{v.paciente}</Texto>
                    {v.tipo === 'extra' ? <Etiqueta texto="Extra" tom="neutra" icone={null} pequena /> : null}
                  </View>
                ),
              },
              { titulo: 'Regra', peso: 1.4, prioridade: 2, celula: (v) => <Texto suave linhas={2}>{v.tipo === 'extra' ? 'Visita extra' : v.regraTexto || nomeDaFrequencia(v.frequenciaDias)}</Texto> },
              { titulo: 'Última visita', prioridade: 2, celula: (v) => <Texto suave>{v.ultima ? curta(diaEmBrasilia(v.ultima)) : '—'}</Texto> },
              {
                titulo: 'Data',
                celula: (v) => <Texto>{v.situacao === 'feita' && v.feitaEm ? dataHora(v.feitaEm) : v.dataPrevista === hoje ? `Hoje, ${curta(v.dataPrevista)}` : dataBr(v.dataPrevista)}</Texto>,
              },
              {
                titulo: 'Quem visita',
                peso: 1.6,
                prioridade: 2,
                celula: (v) => (
                  <View>
                    <Texto linhas={1}>{(v.situacao === 'feita' ? v.feitaPor : v.visitante) || '—'}</Texto>
                    {v.funcao ? (
                      <Texto suave pequeno linhas={1}>
                        {v.funcao}
                      </Texto>
                    ) : null}
                  </View>
                ),
              },
              {
                titulo: 'Situação',
                peso: 1.4,
                celula: (v) => {
                  const s = situacao(v, hoje);
                  return <Etiqueta texto={s.texto} tom={s.tom} icone={null} />;
                },
              },
            ]}
          />
        ) : (
          <View style={{ padding: esp[5] }}>
            <EstadoVazio
              icone="calendario"
              titulo={filtro === 'todas' ? 'Nenhuma visita agendada' : 'Nenhuma visita neste filtro'}
              texto="A frequência das visitas de cada paciente é definida no plano de cuidados dele."
            />
          </View>
        )}
      </Cartao>
      ) : null}
      {agenda.semFrequencia.length ? (
        <Cartao titulo={`Pacientes sem frequência de visita (${agenda.semFrequencia.length})`}>
          <Texto suave pequeno>
            Defina no plano de cuidados de cada um de quanto em quanto tempo alguém da equipe técnica visita a casa.
          </Texto>
          {agenda.semFrequencia.map((p) => (
            <View key={p.contrato} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: esp[2] }}>
              <Texto estilo={{ flex: 1, minWidth: 180 }}>{p.paciente}</Texto>
              <Botao
                titulo={p.podeMudar ? 'Definir no plano' : 'Ver o plano'}
                variante="discreto"
                pequeno
                onPress={() => router.push({ pathname: '/pacientes/[contrato]', params: { contrato: p.contrato, aba: 'plano' } } as unknown as Href)}
              />
            </View>
          ))}
        </Cartao>
      ) : null}
      <Texto suave pequeno>
        Uma visita fica atrasada quando passa da data marcada sem registro no Cuidado em Dia. No dia marcado, só quem vai visitar vê o paciente no app, como o cuidador na
        escala. Ao concluir, a família recebe um resumo curto e os cuidadores recebem as orientações. A lista mostra as visitas feitas nos últimos 90 dias. Cada
        paciente tem uma regra de visitas periódicas: contando da última visita ou em datas fixas (visita recorrente).
      </Texto>

      {aberta && aberta.situacao === 'agendada' ? (
        <GavetaDeAgendar agenda={agenda} visita={aberta} aoFechar={() => setAberta(null)} aoMudar={carregar} />
      ) : null}
      {aberta && aberta.situacao !== 'agendada' ? (
        <Gaveta aberta largura={640} titulo={`Visita de ${aberta.paciente}`} subtitulo={aberta.tipo === 'extra' ? 'Visita extra' : 'Visita periódica'} aoFechar={() => setAberta(null)}>
          {aberta.situacao === 'cancelada' ? (
            <Texto>Visita extra marcada para {dataBr(aberta.dataPrevista)} e cancelada{aberta.canceladaEm ? ` em ${dataHora(aberta.canceladaEm)}` : ''}.</Texto>
          ) : aberta.podeVer ? (
            <DetalheDaVisita id={aberta.id} hoje={hoje} />
          ) : (
            <Faixa tom="info" texto="O que foi registrado na visita fica com o responsável técnico e a equipe do paciente." />
          )}
        </Gaveta>
      ) : null}
      {agendando && agenda.pacientes.length ? (
        <GavetaDeAgendar
          agenda={agenda}
          visita={null}
          dataInicial={dataParaAgendar}
          aoFechar={() => {
            setAgendando(false);
            setDataParaAgendar(undefined);
          }}
          aoMudar={carregar}
        />
      ) : null}
      {prevista ? (
        <Gaveta aberta titulo={`Visita prevista de ${prevista.paciente}`} subtitulo={dataBr(prevista.data)} aoFechar={() => setPrevista(null)}>
          <Texto>Regra: {prevista.regra}.</Texto>
          <Texto>
            Quem visita: {prevista.visitante || '—'}
            {prevista.funcao ? `, ${prevista.funcao.toLowerCase()}` : ''}.
          </Texto>
          <Texto suave>
            {prevista.modo === 'datas_fixas'
              ? 'Esta data é da série de visitas recorrentes. Ela vira a visita agendada quando a anterior for feita (as datas não andam se uma visita atrasar).'
              : 'Previsão: a data conta a partir do dia em que a visita anterior for feita, então pode mudar.'}
          </Texto>
          <Botao
            titulo="Mudar a regra no plano de cuidados"
            variante="secundario"
            pequeno
            icone="paciente"
            onPress={() => {
              setPrevista(null);
              router.push({ pathname: '/pacientes/[contrato]', params: { contrato: prevista.contrato, aba: 'plano' } } as unknown as Href);
            }}
          />
        </Gaveta>
      ) : null}
      {diaAberto ? (
        <Gaveta aberta titulo={`Visitas de ${dataBr(diaAberto.data)}`} aoFechar={() => setDiaAberto(null)}>
          {diaAberto.itens.map((it) => (
            <View key={it.chave} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2] }}>
              <Texto peso="medio" estilo={{ flex: 1, minWidth: 160 }}>
                {it.texto}
              </Texto>
              <Etiqueta texto={it.detalhe ?? ''} tom={it.tom} icone={null} pequena />
              <Botao
                titulo="Abrir"
                variante="discreto"
                pequeno
                onPress={() => {
                  setDiaAberto(null);
                  it.aoAbrir();
                }}
              />
            </View>
          ))}
        </Gaveta>
      ) : null}
      {agendando && !agenda.pacientes.length ? (
        <Gaveta aberta titulo="Agendar visita extra" aoFechar={() => setAgendando(false)}>
          <Texto>Nenhum paciente com contrato em andamento em que você possa agendar visita.</Texto>
        </Gaveta>
      ) : null}
    </View>
  );
}

function PaginaDeVisitas({ clinica }: { clinica: MinhaClinica }) {
  const [agendando, setAgendando] = useState(false);
  if (!clinica.tecnico && !clinica.administrativo && !clinica.profissional) {
    return (
      <Pagina titulo="Visitas de supervisão">
        <EstadoVazio icone="calendario" titulo="Sem acesso" texto="A agenda de visitas é do responsável técnico, do administrativo e dos coordenadores de cuidados." />
      </Pagina>
    );
  }
  return (
    <Pagina
      titulo="Visitas de supervisão"
      subtitulo="A frequência vem do plano de cuidados de cada paciente. Quem visita registra pelo Cuidado em Dia, na casa do paciente."
      acoes={<Botao titulo="Agendar visita" icone="mais" onPress={() => setAgendando(true)} />}>
      <AgendaDeVisitas clinica={clinica} agendando={agendando} setAgendando={setAgendando} />
    </Pagina>
  );
}

export default function TelaDeVisitas() {
  return <ComClinica>{(clinica) => <PaginaDeVisitas clinica={clinica} />}</ComClinica>;
}
