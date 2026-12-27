/**
 * relatorios/eficiencia.tsx — Relatórios › Eficiência (etapa 4, aprovada em 12/12/2026).
 *
 * Para o técnico (todos os cuidadores) e o profissional (só os cuidadores dos
 * pacientes da equipe dele). A nota da clínica e a de cada cuidador são dos
 * últimos 30 dias, só com os plantões feitos na clínica; "geral" é a nota do
 * cadastro do cuidador (todas as clínicas e famílias). O histórico tem um ponto
 * por semana (gravado todo dia às 03:00). Clicar num cuidador abre os itens,
 * a evolução e onde perdeu nota.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Estrelas } from '@/componentes/eficiencia/estrelas';
import { svgDaEvolucao } from '@/componentes/eficiencia/grafico';
import { GraficoSvg } from '@/componentes/paciente/relatorio/grafico-na-tela';
import { Faixa } from '@/componentes/ui/avisos';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Pagina } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  COMPONENTES,
  eficienciaDaClinica,
  NOMES_CLASSIFICACAO,
  NOMES_COMPONENTE,
  notaBR,
  TOM_DA_CLASSIFICACAO,
  type CuidadorNaEficiencia,
  type EficienciaDaClinica,
} from '@/servidor/eficiencia';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Meses = '3' | '6' | '12';
const PERIODOS: { rotulo: string; valor: Meses }[] = [
  { rotulo: '3 meses', valor: '3' },
  { rotulo: '6 meses', valor: '6' },
  { rotulo: '12 meses', valor: '12' },
];

const quando = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

function Evolucao({ pontos, descricao }: { pontos: { dia: string; indice: number | null }[]; descricao: string }) {
  if (pontos.filter((p) => p.indice !== null).length < 2)
    return <Texto suave>O histórico é gravado todo dia às 03:00 e mostra um ponto por semana. A evolução aparece a partir da segunda semana com nota.</Texto>;
  return <GraficoSvg svg={svgDaEvolucao(pontos)} descricao={descricao} />;
}

function DetalheDoCuidador({ x, minimo, aoFechar }: { x: CuidadorNaEficiencia; minimo: number; aoFechar: () => void }) {
  const c = useCores();
  return (
    <Gaveta
      aberta
      titulo={x.nome}
      subtitulo={`${x.vinculo_trabalho ? x.vinculo_trabalho.toUpperCase() + ' · ' : ''}${x.plantoes} ${x.plantoes === 1 ? 'plantão' : 'plantões'} na clínica nos últimos 30 dias`}
      aoFechar={aoFechar}>
      <View style={{ gap: esp[4] }}>
        <View style={{ gap: esp[1] }}>
          {x.indice !== null ? (
            <View style={{ flexDirection: 'row', gap: esp[3], alignItems: 'center', flexWrap: 'wrap' }}>
              <Texto peso="forte">{`Nota na clínica: ${notaBR(x.indice)}`}</Texto>
              {x.estrelas !== null ? <Estrelas valor={x.estrelas} /> : null}
              {x.classificacao ? <Etiqueta texto={NOMES_CLASSIFICACAO[x.classificacao]} tom={TOM_DA_CLASSIFICACAO[x.classificacao]} /> : null}
            </View>
          ) : (
            <Texto suave>{`Sem nota ainda na clínica: precisa de ${minimo} plantões nos últimos 30 dias.`}</Texto>
          )}
          {x.geral?.indice !== null && x.geral?.indice !== undefined ? (
            <Texto suave pequeno>{`Nota geral (cadastro, todas as clínicas e famílias): ${notaBR(x.geral.indice)} · ${x.geral.plantoes} plantões`}</Texto>
          ) : null}
        </View>
        <View style={{ gap: esp[1] }}>
          <Texto peso="forte">Itens da nota</Texto>
          {COMPONENTES.map((k) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Texto>{NOMES_COMPONENTE[k]}</Texto>
              <Texto peso="medio">{x.componentes[k] === null || x.componentes[k] === undefined ? 'sem dados' : notaBR(x.componentes[k])}</Texto>
            </View>
          ))}
        </View>
        <View style={{ gap: esp[2] }}>
          <Texto peso="forte">Evolução</Texto>
          <Evolucao pontos={x.historico} descricao={`Evolução da eficiência de ${x.nome}`} />
        </View>
        <View style={{ gap: esp[3] }}>
          <Texto peso="forte">Onde perdeu nota (últimos 30 dias)</Texto>
          {x.perdeu.length === 0 ? <Texto suave>Nenhum item perdeu nota.</Texto> : null}
          {x.perdeu.slice(0, 100).map((p, i) => (
            <View key={i} style={{ borderLeftWidth: 3, borderLeftColor: p.nota < 50 ? c.perigo : c.atencao, paddingLeft: esp[3], gap: 2 }}>
              <Texto peso="medio">{p.titulo}</Texto>
              <Texto suave pequeno>
                {[quando(p.quando), p.paciente, NOMES_COMPONENTE[p.componente], p.minutos === null ? 'sem registro' : `${p.minutos} min de diferença`, `nota ${notaBR(p.nota)}`]
                  .filter(Boolean)
                  .join(' · ')}
              </Texto>
            </View>
          ))}
        </View>
      </View>
    </Gaveta>
  );
}

function Eficiencia({ clinica }: { clinica: MinhaClinica }) {
  const [meses, setMeses] = useState<Meses>('3');
  const [dados, setDados] = useState<EficienciaDaClinica | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      setDados(null);
      setErro(null);
      eficienciaDaClinica(clinica.id, Number(meses))
        .then((d) => vivo && setDados(d))
        .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
      return () => {
        vivo = false;
      };
    }, [clinica.id, meses])
  );

  const cl = dados?.clinica ?? null;
  const comNota = (dados?.cuidadores ?? []).filter((x) => x.indice !== null);
  const conta = (k: 'atencao' | 'critico') => comNota.filter((x) => x.classificacao === k).length;
  const selecionado = dados?.cuidadores.find((x) => x.usuario_id === aberto) ?? null;

  return (
    <View style={{ gap: esp[4] }}>
      <Filtros opcoes={PERIODOS} valor={meses} aoEscolher={setMeses} />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {!dados && !erro ? (
        <Cartao>
          <Esqueleto linhas={6} />
        </Cartao>
      ) : null}
      {dados ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3] }}>
            {clinica.tecnico ? (
              <Indicador
                icone="estrela"
                rotulo="Eficiência da clínica"
                valor={notaBR(cl?.indice)}
                detalhe={cl?.classificacao ? `${NOMES_CLASSIFICACAO[cl.classificacao]} · ${cl.plantoes} plantões` : 'sem nota ainda'}
                tom={cl?.classificacao ? TOM_DA_CLASSIFICACAO[cl.classificacao] : undefined}
              />
            ) : null}
            <Indicador icone="pessoas" rotulo="Cuidadores com nota" valor={String(comNota.length)} detalhe={`de ${dados.cuidadores.length} com plantão em 30 dias`} />
            <Indicador icone="alerta" rotulo="Em Atenção" valor={String(conta('atencao'))} detalhe="nota de 80 a 89,9" tom={conta('atencao') ? 'atencao' : undefined} />
            <Indicador icone="alerta" rotulo="Em Crítico" valor={String(conta('critico'))} detalhe="nota abaixo de 80" tom={conta('critico') ? 'perigo' : undefined} />
          </View>

          {clinica.tecnico ? (
            <Cartao titulo="Evolução da clínica">
              <Evolucao pontos={dados.historico_clinica} descricao="Evolução da eficiência da clínica" />
            </Cartao>
          ) : null}

          <Cartao titulo="Por cuidador" semRespiro gap={esp[2]}>
            {dados.cuidadores.length ? (
              <Tabela
                linhas={dados.cuidadores}
                chave={(x) => x.usuario_id}
                aoEscolher={(x) => setAberto(x.usuario_id)}
                colunas={[
                  {
                    titulo: 'Cuidador',
                    peso: 2,
                    celula: (x) => (
                      <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'center', flexWrap: 'wrap' }}>
                        <Texto peso="medio">{x.nome}</Texto>
                        {x.vinculo_trabalho ? <Etiqueta texto={x.vinculo_trabalho.toUpperCase()} tom={x.vinculo_trabalho === 'pj' ? 'info' : 'neutra'} /> : null}
                      </View>
                    ),
                  },
                  { titulo: 'Nota', celula: (x) => <Texto peso="forte">{x.indice === null ? 'sem nota' : notaBR(x.indice)}</Texto> },
                  { titulo: 'Estrelas', prioridade: 2, peso: 1.3, celula: (x) => (x.estrelas !== null ? <Estrelas valor={x.estrelas} tamanho={15} /> : <Texto suave>—</Texto>) },
                  {
                    titulo: 'Situação',
                    prioridade: 2,
                    celula: (x) => (x.classificacao ? <Etiqueta texto={NOMES_CLASSIFICACAO[x.classificacao]} tom={TOM_DA_CLASSIFICACAO[x.classificacao]} /> : <Texto suave>—</Texto>),
                  },
                  { titulo: 'Plantões', prioridade: 2, celula: (x) => <Texto>{String(x.plantoes)}</Texto> },
                  { titulo: 'Cuidados', prioridade: 3, celula: (x) => <Texto>{notaBR(x.componentes.cuidados)}</Texto> },
                  { titulo: 'Pontualidade', prioridade: 3, celula: (x) => <Texto>{notaBR(x.componentes.pontualidade)}</Texto> },
                  { titulo: 'Geral', prioridade: 3, celula: (x) => <Texto suave>{notaBR(x.geral?.indice)}</Texto> },
                ]}
              />
            ) : (
              <View style={{ paddingHorizontal: esp[5], paddingBottom: esp[4] }}>
                <EstadoVazio icone="estrela" titulo="Nenhum cuidador com nota" texto="As notas aparecem depois que os plantões são encerrados. Elas são calculadas a cada 5 minutos." />
              </View>
            )}
          </Cartao>
          <Texto suave pequeno>
            {`Nota de 0 a 100 dos últimos ${dados.janela_dias} dias, só com os plantões feitos na clínica. Pesos: cuidados no horário 50, pontualidade 25, registro na hora 10, encerramento 10, pendências 5. Com menos de ${dados.minimo_plantoes} plantões não há nota. "Geral" é a nota do cadastro do cuidador, com todas as clínicas e famílias. Os critérios são da Nexxiva, iguais para todas as clínicas.`}
          </Texto>
        </>
      ) : null}
      {selecionado && dados ? <DetalheDoCuidador x={selecionado} minimo={dados.minimo_plantoes} aoFechar={() => setAberto(null)} /> : null}
    </View>
  );
}

function PaginaDeEficiencia({ clinica }: { clinica: MinhaClinica }) {
  if (!clinica.tecnico && !clinica.profissional) {
    return (
      <Pagina titulo="Eficiência">
        <EstadoVazio icone="arquivo" titulo="Sem acesso" texto="A eficiência por cuidador é do responsável técnico e dos coordenadores de cuidados." />
      </Pagina>
    );
  }
  return (
    <Pagina titulo="Eficiência" subtitulo={clinica.tecnico ? 'Relatórios · eficiência da clínica e dos cuidadores' : 'Relatórios · cuidadores dos seus pacientes'}>
      <Eficiencia clinica={clinica} />
    </Pagina>
  );
}

export default function TelaDeEficiencia() {
  return <ComClinica>{(clinica) => <PaginaDeEficiencia clinica={clinica} />}</ComClinica>;
}
