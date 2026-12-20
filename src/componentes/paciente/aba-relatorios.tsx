/**
 * aba-relatorios.tsx — página do paciente → aba Indicadores (etapa 2 dos relatórios,
 * proposta aprovada em 12/12/2026).
 *
 * O relatório de cuidados do paciente no período (7 dias por padrão desde 20/12/2026, 30 dias ou 3 meses;
 * contrato encerrado: todo o período do contrato): os indicadores (comparados
 * com o período anterior), um gráfico por medição com a faixa de referência e
 * os pontos fora em destaque, o resumo e a lista das medições fora da faixa,
 * os medicamentos, as ocorrências e as observações dos plantões. "Gerar PDF"
 * abre a impressão do navegador com o mesmo conteúdo.
 *
 * Quem vê: os mesmos que veem os Registros (técnico e equipe; o administrativo não, D3).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { ALTURA_DO_GRAFICO, numeroBR, svgDoRelatorio } from '@/componentes/paciente/relatorio/grafico';
import { GraficoSvg } from '@/componentes/paciente/relatorio/grafico-na-tela';
import { htmlDoRelatorio, imprimirRelatorio } from '@/componentes/paciente/relatorio/pdf';
import { cartoesDoRelatorio, desvioTexto, diaHora, LEGENDA_DO_GRAFICO, textoDoPeriodo } from '@/componentes/paciente/relatorio/textos';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Filtros } from '@/componentes/ui/filtros';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import { chaveDoDia } from '@/regras/agenda/dia';
import { resumoDaSerie, textoDaFaixa, textoDaMedicao, type SerieDeMedicoes } from '@/regras/relatorios/consulta';
import { logoParaRelatorio } from '@/servidor/marca-clinica';
import { idade, nomeDoPaciente, type Paciente } from '@/servidor/pacientes';
import {
  carregarRelatorio,
  intervaloAnterior,
  montarRelatorio,
  ultimosDias,
  type DadosDoRelatorio,
  type Intervalo,
  type MedicaoComAutor,
} from '@/servidor/relatorio-paciente';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Periodo = '7' | '30' | '90';
const PERIODOS: { rotulo: string; valor: Periodo }[] = [
  { rotulo: '7 dias', valor: '7' },
  { rotulo: '30 dias', valor: '30' },
  { rotulo: '3 meses', valor: '90' },
];

function intervaloDo(p: Paciente, periodo: Periodo, encerrado: boolean): { atual: Intervalo; anterior: Intervalo | null } {
  if (encerrado && p.inicioEm && p.fimEm) return { atual: { de: chaveDoDia(new Date(p.inicioEm)), ate: chaveDoDia(new Date(p.fimEm)) }, anterior: null };
  const atual = ultimosDias(Number(periodo), new Date());
  return { atual, anterior: intervaloAnterior(atual) };
}

export function AbaRelatorios({ p, encerrado = false }: { p: Paciente; encerrado?: boolean }) {
  const c = useCores();
  const [periodo, setPeriodo] = useState<Periodo>('7');
  const [dados, setDados] = useState<{ chave: string; d: DadosDoRelatorio } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const { atual, anterior } = intervaloDo(p, periodo, encerrado);
  const chave = `${atual.de}|${atual.ate}`;

  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      setErro(null);
      carregarRelatorio(p.contrato, atual, anterior)
        .then((d) => vivo && setDados({ chave, d }))
        .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
      return () => {
        vivo = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [p.contrato, chave])
  );

  const r = useMemo(() => (dados && dados.chave === chave ? montarRelatorio(dados.d, atual, anterior, new Date()) : null), [dados, chave]); // eslint-disable-line react-hooks/exhaustive-deps

  const { clinica } = useSessao();
  const [gerando, setGerando] = useState(false);
  const gerarPdf = async () => {
    if (!r) return;
    setGerando(true);
    try {
      const logo = await logoParaRelatorio(clinica?.id);
      const anos = Number(idade(p.nascimento)?.split(' ')[0]);
      imprimirRelatorio(htmlDoRelatorio(r, { nome: nomeDoPaciente(p), idade: Number.isFinite(anos) ? anos : null }, new Date(), { nome: clinica?.nome ?? '', logo }));
    } finally {
      setGerando(false);
    }
  };

  return (
    <View style={{ gap: esp[4] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: esp[3] }}>
        <View style={{ gap: esp[1] }}>
          {encerrado ? <Texto peso="medio">Todo o período do contrato</Texto> : <Filtros opcoes={PERIODOS} valor={periodo} aoEscolher={setPeriodo} />}
          <Texto suave pequeno>
            {textoDoPeriodo({ periodo: atual })}
            {anterior ? ' · comparado com os dias anteriores' : ''}
          </Texto>
        </View>
        <Botao titulo="Gerar PDF" icone="arquivo" variante="secundario" onPress={() => void gerarPdf()} desabilitado={!r} ocupado={gerando} />
      </View>

      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {!r && !erro ? (
        <Cartao>
          <Esqueleto linhas={8} />
        </Cartao>
      ) : null}

      {r ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3] }}>
            {cartoesDoRelatorio(r).map((k) => (
              <Indicador key={k.rotulo} rotulo={k.rotulo} valor={k.valor} detalhe={k.detalhe} tom={k.tom} icone={k.icone} />
            ))}
          </View>

          <Cartao titulo="Gráficos das medições" gap={esp[4]}>
            {r.medicoes.series.length ? (
              <>
                <Texto suave pequeno>
                  {LEGENDA_DO_GRAFICO}
                </Texto>
                {r.medicoes.series.map((s) => (
                  <View key={s.serie} style={{ gap: esp[1] }}>
                    <Texto peso="forte">
                      {s.titulo}
                      {s.unidade ? ` (${s.unidade})` : ''}
                    </Texto>
                    <Texto suave pequeno>
                      {resumoDaSerie(s)}
                    </Texto>
                    <GraficoNaLargura serie={s} descricao={`Gráfico de ${s.titulo}: ${resumoDaSerie(s)}`} borda={c.borda} />
                  </View>
                ))}
              </>
            ) : (
              <EstadoVazio icone="paciente" titulo="Nenhuma medição" texto="Nada medido neste período." />
            )}
          </Cartao>

          {r.medicoes.resumo.length ? (
            <Cartao titulo="Resumo das medições" semRespiro gap={esp[2]}>
              <Tabela
                linhas={r.medicoes.resumo}
                chave={(l) => l.chave}
                colunas={[
                  { titulo: 'Medição', peso: 2, celula: (l) => <Texto peso="medio">{l.titulo}{l.unidade ? ` (${l.unidade})` : ''}</Texto> },
                  { titulo: 'Mínimo', prioridade: 2, celula: (l) => <Texto>{numeroBR(l.minimo)}</Texto> },
                  { titulo: 'Máximo', prioridade: 2, celula: (l) => <Texto>{numeroBR(l.maximo)}</Texto> },
                  { titulo: 'Média', prioridade: 2, celula: (l) => <Texto>{numeroBR(l.media)}</Texto> },
                  { titulo: 'Fora da faixa', celula: (l) => <Texto cor={l.fora ? c.perigo : undefined} peso={l.fora ? 'forte' : 'normal'}>{`${l.fora} de ${l.n}`}</Texto> },
                  { titulo: 'Maior desvio', peso: 1.5, prioridade: 3, celula: (l) => <Texto suave>{desvioTexto(l)}</Texto> },
                ]}
              />
            </Cartao>
          ) : null}

          <Cartao titulo={`Medições fora da faixa (${r.medicoes.foraDaFaixa.length})`} semRespiro gap={esp[2]}>
            {r.medicoes.foraDaFaixa.length ? (
              <Tabela<MedicaoComAutor>
                linhas={r.medicoes.foraDaFaixa}
                chave={(m) => m.id}
                colunas={[
                  { titulo: 'Quando', celula: (m) => <Texto>{diaHora(m.quando)}</Texto> },
                  { titulo: 'Medição', peso: 1.5, prioridade: 2, celula: (m) => <Texto>{m.titulo}</Texto> },
                  {
                    titulo: 'Valor',
                    peso: 1.5,
                    celula: (m) => (
                      <Texto cor={c.perigo} peso="forte">
                        {`${m.indicador === 'acima' || m.indicadorDiastolica === 'acima' ? '▲' : '▼'} ${textoDaMedicao(m)}`}
                      </Texto>
                    ),
                  },
                  { titulo: 'Faixa', prioridade: 2, celula: (m) => <Texto suave>{textoDaFaixa(m) || '—'}</Texto> },
                  { titulo: 'Quem mediu', peso: 1.5, prioridade: 3, celula: (m) => <Texto>{m.autor || '—'}</Texto> },
                ]}
              />
            ) : (
              <View style={{ paddingHorizontal: esp[5], paddingBottom: esp[4] }}>
                <Texto suave>Nenhuma medição fora da faixa no período.</Texto>
              </View>
            )}
          </Cartao>

          <Cartao titulo="Medicamentos" semRespiro gap={esp[2]}>
            {r.medicamentos.length ? (
              <Tabela
                linhas={r.medicamentos}
                chave={(m) => m.id}
                colunas={[
                  {
                    titulo: 'Medicamento',
                    peso: 2,
                    celula: (m) => (
                      <View>
                        <Texto peso="medio">{m.titulo}</Texto>
                        {m.suspensoEm ? <Texto suave pequeno>{`Suspenso em ${diaHora(m.suspensoEm).slice(0, 5)}`}</Texto> : null}
                      </View>
                    ),
                  },
                  { titulo: 'Dose · via', prioridade: 3, celula: (m) => <Texto suave>{[m.dose, m.via].filter(Boolean).join(' · ') || '—'}</Texto> },
                  { titulo: 'Horários', peso: 2, prioridade: 2, celula: (m) => <Texto suave>{m.horarios}</Texto> },
                  { titulo: 'Dadas', celula: (m) => <Texto>{String(m.dadas)}</Texto> },
                  {
                    titulo: 'Não dadas',
                    peso: 1.5,
                    celula: (m) => (
                      <View>
                        <Texto cor={m.naoDadas ? c.atencao : undefined}>{String(m.naoDadas)}</Texto>
                        {m.motivos.length ? <Texto suave pequeno>{m.motivos.join(', ')}</Texto> : null}
                      </View>
                    ),
                  },
                ]}
              />
            ) : (
              <View style={{ paddingHorizontal: esp[5], paddingBottom: esp[4] }}>
                <Texto suave>Nenhum medicamento no plano neste período.</Texto>
              </View>
            )}
          </Cartao>

          <Cartao titulo="Ocorrências e observações dos plantões" gap={esp[3]}>
            {r.ocorrencias.lista.length === 0 && r.plantoes.length === 0 ? <Texto suave>Nenhuma ocorrência nem observação de plantão no período.</Texto> : null}
            {r.ocorrencias.lista.map((o) => (
              <View key={o.id} style={{ borderLeftWidth: 3, borderLeftColor: o.situacao === 'pendente' ? c.perigo : c.atencao, paddingLeft: esp[3], gap: 2 }}>
                <Texto peso="forte">{`${diaHora(o.aconteceuEm || o.registradaEmUtc)} · ${o.titulo || 'Ocorrência'}${o.situacao === 'pendente' ? ' · sem atendimento' : ' · atendida'}`}</Texto>
                {o.descricao ? <Texto>{o.descricao}</Texto> : null}
                {o.medidas ? <Texto suave>{`Medidas tomadas: ${o.medidas}`}</Texto> : null}
                {o.procedimento ? <Texto suave>{`Procedimento: ${o.procedimento}`}</Texto> : null}
              </View>
            ))}
            {r.plantoes.map((x) => (
              <View key={x.id} style={{ borderLeftWidth: 3, borderLeftColor: c.borda, paddingLeft: esp[3], gap: 2 }}>
                <Texto peso="forte">{`${diaHora(x.quando)} · plantão de ${x.autor}`}</Texto>
                {x.observacoes ? <Texto>{`Observações: ${x.observacoes}`}</Texto> : null}
                {x.recomendacoes ? <Texto suave>{`Recomendações: ${x.recomendacoes}`}</Texto> : null}
              </View>
            ))}
          </Cartao>
        </>
      ) : null}
    </View>
  );
}

/**
 * O gráfico ocupa toda a largura do cartão (como as tabelas): o SVG é desenhado na largura
 * medida da tela, com a mesma altura e o mesmo tamanho de letra (não é só esticado).
 */
function GraficoNaLargura({ serie, descricao, borda }: { serie: SerieDeMedicoes; descricao: string; borda: string }) {
  const [largura, setLargura] = useState(0);
  const svg = useMemo(() => (largura ? svgDoRelatorio(serie, Math.max(320, Math.round(largura))) : ''), [serie, largura]);
  return (
    <View
      onLayout={(e) => setLargura(e.nativeEvent.layout.width - 2)}
      style={{ width: '100%', minHeight: largura ? undefined : ALTURA_DO_GRAFICO, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: borda }}
    >
      {svg ? <GraficoSvg svg={svg} descricao={descricao} /> : null}
    </View>
  );
}
