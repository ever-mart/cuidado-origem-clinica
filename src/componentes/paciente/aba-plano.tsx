/**
 * aba-plano.tsx — página do paciente → Plano de cuidados (etapa 5).
 *
 * Igual ao menu Cuidados do app: um cartão para cada tipo, na mesma ordem
 * (Medicamentos, Medições, Controles diários, Atividades, Procedimentos,
 * Consultas), e os Turnos. Os cartões abrem e fecham em sanfona (um aberto
 * por vez; Medicamentos começa aberto): fechado, mostra quantos itens tem e o
 * alerta de estoque; aberto, a lista. No topo, "Novo cuidado" escolhe o tipo
 * sem precisar rolar a página. Clicar num item abre o formulário dele (os
 * mesmos campos do app). Medicamentos com
 * controle de estoque mostram quanto resta (a mesma conta do app).
 * Quem muda são os profissionais da equipe do paciente (Corresponsáveis),
 * aqui ou no app. O técnico e os cuidadores só veem.
 * Entrar na equipe (25/12/2026): o responsável técnico que ainda não está na
 * equipe do paciente entra por aqui, com um botão, sem passar pela aba Equipe.
 * Quem confere se ele pode é o banco (clinica_adicionar_a_equipe).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { EditorDeCuidado, EditorDeTurno, type Edicao } from '@/componentes/paciente/editor-plano';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { DuasColunas } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { descreverRecorrencia, lerRecorrencia } from '@/regras/agenda/recorrencia';
import { lerDadosControle } from '@/regras/cuidados/controles';
import { descreverEstoque } from '@/regras/cuidados/estoque';
import type { CategoriaCuidado } from '@/regras/cuidados/tipos';
import { NOMES_DIAS, normalizarDias, type DiaSemana } from '@/regras/turnos/horario';
import { t } from '@/textos';
import { useAoVivo } from '@/servidor/ao-vivo';
import { adicionarAEquipe, planoDoPaciente, type CuidadoDoPlano, type PlanoCompleto, type TurnoDoPlano } from '@/servidor/paciente-clinico';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

/** A ordem do menu Cuidados do app. */
const CATEGORIAS: { categoria: CategoriaCuidado; icone: NomeDoIcone }[] = [
  { categoria: 'medicamento', icone: 'remedio' },
  { categoria: 'medicao', icone: 'paciente' },
  { categoria: 'controle_diario', icone: 'arquivo' },
  { categoria: 'atividade', icone: 'pessoas' },
  { categoria: 'procedimento', icone: 'curativo' },
  { categoria: 'consulta', icone: 'relogio' },
];

const SIGLA: Record<DiaSemana, string> = { 0: 'dom.', 1: 'seg.', 2: 'ter.', 3: 'qua.', 4: 'qui.', 5: 'sex.', 6: 'sáb.' };
const dataBr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');

function quandoDoCuidado(c: CuidadoDoPlano): string {
  if (c.categoria === 'controle_diario') {
    const d = lerDadosControle(c.dados);
    return d ? `quando acontecer · desde ${dataBr(d.inicio)}${d.fim ? ` até ${dataBr(d.fim)}` : ''}` : 'quando acontecer';
  }
  const r = lerRecorrencia(c.dados);
  if (!r) return t.resumo.semHorario;
  try {
    return descreverRecorrencia(r, NOMES_DIAS);
  } catch {
    return '—';
  }
}

function detalheDoCuidado(c: CuidadoDoPlano): string {
  const d = c.dados;
  if (c.categoria === 'medicamento') return [d.dose, d.via, d.observacoes].filter((x) => typeof x === 'string' && x.trim()).join(' · ');
  if (c.categoria === 'medicao') {
    const min = typeof d.referenciaMinima === 'number' ? d.referenciaMinima : null;
    const max = typeof d.referenciaMaxima === 'number' ? d.referenciaMaxima : null;
    const ref = min !== null && max !== null ? t.resumo.referenciaEntre(min, max) : min !== null ? t.resumo.referenciaMinima(min) : max !== null ? t.resumo.referenciaMaxima(max) : t.resumo.semReferencia;
    return [typeof d.unidade === 'string' ? d.unidade : '', ref].filter(Boolean).join(' · ');
  }
  return typeof d.instrucoes === 'string' ? d.instrucoes : '';
}

export function horarioDoTurno(tr: TurnoDoPlano): string {
  const [h, m] = tr.horaInicio.split(':').map(Number);
  const fim = (h * 60 + m + Math.round(tr.duracaoHoras * 60)) % (24 * 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${tr.horaInicio}–${p(Math.floor(fim / 60))}:${p(fim % 60)}`;
}

export function diasDoTurno(dias: DiaSemana[]): string {
  const n = normalizarDias(dias);
  if (n.length === 7) return 'Todos os dias';
  if (n.join() === '1,2,3,4,5') return 'Seg. a sex.';
  if (n.join() === '0,6') return 'Sáb. e dom.';
  return n.map((d) => SIGLA[d]).join(', ');
}

export function AbaPlano({ p, tecnico, aoMudar }: { p: PacienteDetalhado; tecnico: boolean; aoMudar: () => Promise<void> }) {
  const c = useCores();
  const avisar = useAvisos();
  const usuarioId = useSessao().sessao?.user.id ?? null;
  const [entrando, setEntrando] = useState(false);
  const [plano, setPlano] = useState<PlanoCompleto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [aberto, setAberto] = useState<CategoriaCuidado | null>('medicamento');
  const [escolhendo, setEscolhendo] = useState(false);
  const emAndamento = p.estado === 'ativo' || p.estado === 'em_aviso';
  const podeEditar = p.meuPapel === 'responsavel' && emAndamento;
  // Gestão pela família (migração 20270109120000): o profissional da clínica entra como
  // Cuidador e muda só os turnos (escala dos cuidadores); o banco confere de novo.
  const gestaoFamilia = p.gestao === 'familia';
  const podeEditarTurnos = podeEditar || (gestaoFamilia && p.minhaEquipe && p.meuPapel === 'cuidador' && emAndamento);
  const podeEntrar = tecnico && !!usuarioId && !p.minhaEquipe && emAndamento;

  const carregar = useCallback(async () => {
    try {
      setPlano(await planoDoPaciente(p.contrato));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [p.contrato]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );
  // Ao vivo: o plano muda quando alguém salva um cuidado ou turno no app. Não recarrega com o editor aberto.
  useAoVivo([p.contrato], () => {
    if (!edicao) void carregar();
  });

  if (!plano) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}</Cartao>;

  const novo = (e: Edicao) => {
    setEscolhendo(false);
    if (e.tipo === 'cuidado') setAberto(e.categoria);
    setEdicao(e);
  };

  const aoSalvar = async () => {
    setEdicao(null);
    await carregar();
  };

  const entrarNaEquipe = async () => {
    if (!usuarioId) return;
    setEntrando(true);
    try {
      await adicionarAEquipe(p.contrato, [usuarioId]);
      avisar(gestaoFamilia ? 'Você entrou na equipe deste paciente. Já pode ajustar os turnos.' : 'Você entrou na equipe deste paciente. Já pode mudar o plano de cuidados.');
      // O papel novo vem com o paciente; o plano vem junto para a tela já abrir atualizada.
      await Promise.all([aoMudar(), carregar()]);
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setEntrando(false);
    }
  };

  function cartaoDa(categoria: CategoriaCuidado, icone: NomeDoIcone) {
    const tl = t.cuidados.lista[categoria];
    const lista = plano!.cuidados.filter((x) => x.categoria === categoria).sort((a, b) => Number(b.ativo) - Number(a.ativo));
    const ehMedicamento = categoria === 'medicamento';
    const estaAberto = aberto === categoria;
    const noMinimo = ehMedicamento ? lista.filter((x) => x.ativo && plano!.estoque.get(x.registroId)?.noMinimo).length : 0;
    const ativos = lista.filter((x) => x.ativo).length;
    const contagem = lista.length === 0 ? 'nenhum' : ativos === lista.length ? `${lista.length}` : `${ativos} ativos de ${lista.length}`;
    return (
      <Cartao key={categoria} semRespiro gap={0}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingHorizontal: esp[5], paddingVertical: esp[4] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: estaAberto }}
            accessibilityLabel={`${tl.titulo}, ${contagem}${estaAberto ? ', aberto' : ', fechado'}`}
            onPress={() => setAberto(estaAberto ? null : categoria)}
            style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
            <Icone nome={estaAberto ? 'acima' : 'abaixo'} cor={c.textoSuave} tamanho={20} />
            <Icone nome={icone} cor={c.destaque} tamanho={18} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
                <Titulo nivel={2}>{tl.titulo}</Titulo>
                <Etiqueta texto={contagem} tom="neutra" icone={null} />
                {noMinimo > 0 ? <Etiqueta texto={noMinimo === 1 ? '1 no estoque mínimo' : `${noMinimo} no estoque mínimo`} tom="atencao" /> : null}
              </View>
              <Texto suave pequeno linhas={estaAberto ? undefined : 1}>
                {t.cuidados.menu[categoria].descricao}
              </Texto>
            </View>
          </Pressable>
          {podeEditar ? <Botao titulo={tl.novo} icone="mais" variante="secundario" pequeno onPress={() => novo({ tipo: 'cuidado', categoria })} /> : null}
        </View>
        {!estaAberto ? null : lista.length === 0 ? (
          <View style={{ paddingHorizontal: esp[5], paddingBottom: esp[4] }}>
            <Texto suave>{tl.vazio}</Texto>
          </View>
        ) : (
          <Tabela
            colunas={[
              {
                titulo: 'Nome',
                peso: 2,
                celula: (x: CuidadoDoPlano) => (
                  <View>
                    <Texto peso="forte" linhas={1}>
                      {x.titulo}
                    </Texto>
                    {detalheDoCuidado(x) ? (
                      <Texto suave pequeno linhas={2}>
                        {detalheDoCuidado(x)}
                      </Texto>
                    ) : null}
                  </View>
                ),
              },
              { titulo: 'Quando', peso: 2, celula: (x: CuidadoDoPlano) => <Texto linhas={2}>{quandoDoCuidado(x)}</Texto> },
              ...(ehMedicamento
                ? [
                    {
                      titulo: 'Estoque',
                      peso: 1.2,
                      prioridade: 2 as const,
                      celula: (x: CuidadoDoPlano) => {
                        const s = plano!.estoque.get(x.registroId);
                        if (!s) return <Texto suave>—</Texto>;
                        return (
                          <View style={{ gap: 2 }}>
                            <Texto>{descreverEstoque(s)}</Texto>
                            {s.noMinimo ? <Etiqueta texto="No mínimo" tom="atencao" icone={null} /> : null}
                          </View>
                        );
                      },
                    },
                  ]
                : []),
              {
                titulo: 'Situação',
                peso: 1,
                prioridade: 2 as const,
                celula: (x: CuidadoDoPlano) => (x.ativo ? <Texto suave>ativo</Texto> : <Etiqueta texto="Desativado" tom="neutra" icone={null} />),
              },
            ]}
            linhas={lista}
            chave={(x) => x.registroId}
            aoEscolher={podeEditar ? (x) => setEdicao({ tipo: 'cuidado', categoria, cuidado: x }) : undefined}
          />
        )}
      </Cartao>
    );
  }

  return (
    <>
      <DuasColunas
        principal={
          <>
            {podeEntrar ? (
              <Cartao titulo={gestaoFamilia ? 'Quer ajustar os turnos?' : 'Quer mudar este plano?'}>
                <Texto suave>
                  {gestaoFamilia
                    ? 'Você ainda não está na equipe deste paciente. Entre na equipe para ajustar os turnos; os cuidados continuam com a família.'
                    : 'Você ainda não está na equipe deste paciente. Entre na equipe para cadastrar e mudar os cuidados e os turnos.'}
                </Texto>
                <View style={{ flexDirection: 'row' }}>
                  <Botao titulo="Entrar na equipe deste paciente" icone="mais" ocupado={entrando} onPress={() => void entrarNaEquipe()} />
                </View>
              </Cartao>
            ) : null}
            {podeEditar ? (
              <Cartao
                titulo="Plano de cuidados"
                acao={<Botao titulo="Novo cuidado" icone="mais" onPress={() => setEscolhendo((v) => !v)} />}>
                {escolhendo ? (
                  <View style={{ gap: esp[2] }}>
                    <Texto suave pequeno>
                      Que tipo de cuidado?
                    </Texto>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
                      {CATEGORIAS.map((x) => (
                        <Botao key={x.categoria} titulo={t.cuidados.lista[x.categoria].novo} variante="secundario" pequeno onPress={() => novo({ tipo: 'cuidado', categoria: x.categoria })} />
                      ))}
                      <Botao titulo="Novo turno" variante="secundario" pequeno onPress={() => novo({ tipo: 'turno' })} />
                    </View>
                  </View>
                ) : (
                  <Texto suave pequeno>
                    Clique num tipo para ver a lista. &quot;Novo cuidado&quot; cadastra sem precisar rolar a página.
                  </Texto>
                )}
              </Cartao>
            ) : null}
            {CATEGORIAS.map((x) => cartaoDa(x.categoria, x.icone))}
          </>
        }
        lateral={
          <>
            <Cartao
              titulo="Turnos"
              gap={esp[3]}
              acao={podeEditarTurnos ? <Botao titulo="Novo turno" icone="mais" variante="discreto" pequeno onPress={() => setEdicao({ tipo: 'turno' })} /> : null}>
              {emAndamento && !plano.turnos.some((x) => x.ativo) ? (
                <Faixa
                  tom="atencao"
                  texto={`${plano.turnos.length === 0 ? 'Nenhum turno cadastrado.' : 'Nenhum turno ligado.'} Sem turno, os cuidadores não conseguem abrir o plantão nem registrar os cuidados no app.`}
                />
              ) : plano.turnos.length === 0 ? (
                <Texto suave>Nenhum turno cadastrado.</Texto>
              ) : null}
              {plano.turnos.map((tr) => (
                <View key={tr.registroId} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
                  <Icone nome="relogio" cor={c.textoSuave} />
                  <View style={{ flex: 1 }}>
                    <Texto peso="forte">
                      {diasDoTurno(tr.diasSemana)} · {horarioDoTurno(tr)}
                    </Texto>
                    <Texto suave pequeno>
                      {tr.qtdCuidadores === 1 ? '1 cuidador' : `${tr.qtdCuidadores} cuidadores`}
                      {tr.ativo ? '' : ' · desligado'}
                    </Texto>
                  </View>
                  {podeEditarTurnos ? <Botao titulo="Editar" variante="discreto" pequeno onPress={() => setEdicao({ tipo: 'turno', turno: tr })} /> : null}
                </View>
              ))}
            </Cartao>
            <Cartao titulo="Quem muda o plano">
              {gestaoFamilia ? (
                <Texto suave>
                  Gestão pela família: a família muda os cuidados pelo app. Os profissionais da equipe do paciente ajustam só os turnos (escala dos cuidadores), aqui ou no
                  app. Cada mudança fica nos Registros (filtro &quot;Agenda&quot;) e no histórico de cada item.
                </Texto>
              ) : (
                <Texto suave>
                  Os profissionais da equipe do paciente, aqui ou no app (é o mesmo plano). O técnico e os cuidadores veem. Cada mudança fica nos Registros (filtro
                  &quot;Agenda&quot;) e no histórico de cada item.
                </Texto>
              )}
              {gestaoFamilia && podeEditarTurnos ? <Faixa tom="info" texto="Você ajusta os turnos. Os cuidados ficam com a família." /> : null}
              {!podeEditarTurnos && !podeEntrar ? (
                <Faixa
                  tom="info"
                  texto={
                    gestaoFamilia
                      ? 'Você vê o plano. Os cuidados ficam com a família; os turnos, com os coordenadores de cuidados da equipe deste paciente.'
                      : 'Você vê o plano. Para mudar, é preciso ser Coordenador de Cuidados da equipe deste paciente.'
                  }
                />
              ) : null}
            </Cartao>
          </>
        }
      />
      {edicao?.tipo === 'cuidado' ? (
        <EditorDeCuidado
          paciente={p}
          edicao={edicao}
          historico={edicao.cuidado ? (plano.historico.get(edicao.cuidado.registroId) ?? []) : []}
          estoque={edicao.cuidado ? (plano.estoque.get(edicao.cuidado.registroId) ?? null) : null}
          aoFechar={() => setEdicao(null)}
          aoSalvar={aoSalvar}
        />
      ) : null}
      {edicao?.tipo === 'turno' ? <EditorDeTurno paciente={p} turno={edicao.turno ?? null} aoFechar={() => setEdicao(null)} aoSalvar={aoSalvar} /> : null}
    </>
  );
}
