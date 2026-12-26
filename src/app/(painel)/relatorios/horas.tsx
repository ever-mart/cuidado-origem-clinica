/**
 * relatorios/horas.tsx — Relatórios › Horas trabalhadas (proposta de relatórios
 * aprovada em 12/12/2026). Cada relatório é um subitem do menu Relatórios.
 *
 * Etapa 3: Horas trabalhadas dos cuidadores, para o técnico e o administrativo
 * (só horários e nomes, nenhum dado clínico). Um resumo por cuidador no
 * período; clicar abre os plantões dele, com os totais por paciente.
 * Exporta CSV (para a folha de pagamento; PJ usa como base de pagamento) e PDF.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { htmlDasHoras } from '@/componentes/relatorios/horas-pdf';
import { imprimirRelatorio } from '@/componentes/paciente/relatorio/pdf';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Pagina } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import { chaveDoDia, somarDias } from '@/regras/agenda/dia';
import type { MinhaClinica } from '@/servidor/clinica';
import { logoParaRelatorio } from '@/servidor/marca-clinica';
import {
  baixarArquivo,
  csvDosPlantoes,
  diaTexto,
  hora,
  horasDaClinica,
  horasTexto,
  NOME_DA_SITUACAO,
  situacaoTexto,
  resumoPorCuidador,
  semFim,
  totaisPorPaciente,
  type PlantaoCalculado,
  type ResumoDoCuidador,
} from '@/servidor/horas';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Periodo = 'mes' | 'mes_passado' | '15' | '7';
const PERIODOS: { rotulo: string; valor: Periodo }[] = [
  { rotulo: 'Este mês', valor: 'mes' },
  { rotulo: 'Mês passado', valor: 'mes_passado' },
  { rotulo: '15 dias', valor: '15' },
  { rotulo: '7 dias', valor: '7' },
];
type Vinculo = 'todos' | 'pj' | 'clt';
const VINCULOS: { rotulo: string; valor: Vinculo }[] = [
  { rotulo: 'Todos', valor: 'todos' },
  { rotulo: 'PJ', valor: 'pj' },
  { rotulo: 'CLT', valor: 'clt' },
];

function intervalo(p: Periodo, agora: Date): { de: string; ate: string } {
  const hoje = chaveDoDia(agora);
  if (p === 'mes') return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
  if (p === 'mes_passado') {
    const fim = somarDias(`${hoje.slice(0, 7)}-01`, -1);
    return { de: `${fim.slice(0, 7)}-01`, ate: fim };
  }
  return { de: somarDias(hoje, -(Number(p) - 1)), ate: hoje };
}

function DetalheDoCuidador({ r, plantoes, aoFechar }: { r: ResumoDoCuidador; plantoes: PlantaoCalculado[]; aoFechar: () => void }) {
  const c = useCores();
  const porPaciente = totaisPorPaciente(plantoes);
  return (
    <Gaveta aberta titulo={r.cuidador} subtitulo={`${r.vinculo ? r.vinculo.toUpperCase() + ' · ' : ''}${r.plantoes} ${r.plantoes === 1 ? 'plantão' : 'plantões'} · ${horasTexto(r.total)} no total`} aoFechar={aoFechar}>
      <View style={{ gap: esp[4] }}>
        <View style={{ gap: esp[1] }}>
          <Texto peso="forte">Por paciente</Texto>
          {porPaciente.map((x) => (
            <Texto key={x.paciente}>{`${x.paciente}: ${x.plantoes} ${x.plantoes === 1 ? 'plantão' : 'plantões'} · ${horasTexto(x.total)}${x.extras ? ` (${horasTexto(x.extras)} extras)` : ''}`}</Texto>
          ))}
        </View>
        <View style={{ gap: esp[3] }}>
          <Texto peso="forte">Plantões</Texto>
          {plantoes.map((p) => (
            <View key={p.id} style={{ borderLeftWidth: 3, borderLeftColor: semFim(p) || p.atrasou ? c.atencao : c.borda, paddingLeft: esp[3], gap: 2 }}>
              <Texto peso="medio">{`${diaTexto(p.dia)} · ${p.paciente}`}</Texto>
              <Texto suave pequeno>{`Turno ${hora(p.previstoInicio)}–${hora(p.previstoFim)} · entrada ${hora(p.entrada)} · saída ${p.saida ? hora(p.saida) : '—'}`}</Texto>
              <Texto pequeno>
                {`${horasTexto(p.total)}${p.extras ? ` (${horasTexto(p.extras)} extras)` : ''}`}
                {p.atrasou ? ` · atraso de ${p.atraso} min` : ''}
                {p.saidaAntecipada ? ` · saiu ${p.saidaAntecipada} min antes` : ''}
              </Texto>
              {p.situacao === 'encerrado_responsavel' && p.saida ? <Texto pequeno suave>{situacaoTexto(p)}</Texto> : null}
              {semFim(p) ? <Texto pequeno cor={c.atencao}>{NOME_DA_SITUACAO[p.situacao]}: conta as horas previstas</Texto> : null}
            </View>
          ))}
        </View>
      </View>
    </Gaveta>
  );
}

function HorasTrabalhadas({ clinica }: { clinica: MinhaClinica }) {
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [vinculo, setVinculo] = useState<Vinculo>('todos');
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<PlantaoCalculado[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const { de, ate } = intervalo(periodo, new Date());

  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      setLista(null);
      setErro(null);
      horasDaClinica(clinica.id, de, ate)
        .then((l) => vivo && setLista(l))
        .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
      return () => {
        vivo = false;
      };
    }, [clinica.id, de, ate])
  );

  const termo = busca.trim().toLowerCase();
  const filtrados = useMemo(
    () =>
      (lista ?? []).filter(
        (p) => (vinculo === 'todos' || p.vinculo === vinculo) && (!termo || p.cuidador.toLowerCase().includes(termo) || p.paciente.toLowerCase().includes(termo))
      ),
    [lista, vinculo, termo]
  );
  const resumo = useMemo(() => resumoPorCuidador(filtrados), [filtrados]);
  const soma = (f: (p: PlantaoCalculado) => number) => filtrados.reduce((t, p) => t + f(p), 0);
  const selecionado = resumo.find((r) => r.cuidadorId === aberto) ?? null;

  return (
    <View style={{ gap: esp[4] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ gap: esp[2] }}>
          <Filtros opcoes={PERIODOS} valor={periodo} aoEscolher={setPeriodo} />
          <Texto suave pequeno>{`${diaTexto(de)} a ${diaTexto(ate)} · plantões que começaram no período`}</Texto>
        </View>
        <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
          <Botao titulo="Exportar CSV" icone="arquivo" variante="secundario" desabilitado={!filtrados.length} onPress={() => baixarArquivo(`horas-${de}-a-${ate}.csv`, csvDosPlantoes(filtrados))} />
          <Botao
            titulo="Gerar PDF"
            icone="arquivo"
            variante="secundario"
            desabilitado={!filtrados.length}
            ocupado={gerando}
            onPress={() => {
              setGerando(true);
              void logoParaRelatorio(clinica.id)
                .then((logo) => imprimirRelatorio(htmlDasHoras(clinica.nome, { de, ate }, filtrados, new Date(), logo)))
                .finally(() => setGerando(false));
            }}
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'center' }}>
        <Filtros opcoes={VINCULOS} valor={vinculo} aoEscolher={setVinculo} />
        <View style={{ minWidth: 220, flexGrow: 1, maxWidth: 320 }}>
          <Campo icone="busca" placeholder="Filtrar por cuidador ou paciente" value={busca} onChangeText={setBusca} />
        </View>
      </View>

      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {lista === null && !erro ? (
        <Cartao>
          <Esqueleto linhas={6} />
        </Cartao>
      ) : null}

      {lista !== null ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3] }}>
            <Indicador rotulo="Total de horas" valor={horasTexto(soma((p) => p.total))} detalhe={`${filtrados.length} plantões · ${horasTexto(soma((p) => p.previstos))} previstas`} icone="relogio" />
            <Indicador rotulo="Horas extras" valor={horasTexto(soma((p) => p.extras))} detalhe="somam no total" icone="mais" />
            <Indicador
              rotulo="Atrasos na entrada"
              valor={String(filtrados.filter((p) => p.atrasou).length)}
              detalhe="mais de 15 min depois do início"
              tom={filtrados.some((p) => p.atrasou) ? 'atencao' : undefined}
              icone="alerta"
            />
            <Indicador
              rotulo="Sem fim informado"
              valor={String(filtrados.filter(semFim).length)}
              detalhe="contam as horas previstas"
              tom={filtrados.some(semFim) ? 'atencao' : undefined}
              icone="sino"
            />
          </View>

          <Cartao titulo="Por cuidador" semRespiro gap={esp[2]}>
            {resumo.length ? (
              <Tabela
                linhas={resumo}
                chave={(r) => r.cuidadorId}
                aoEscolher={(r) => setAberto(r.cuidadorId)}
                colunas={[
                  {
                    titulo: 'Cuidador',
                    peso: 2,
                    celula: (r) => (
                      <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'center', flexWrap: 'wrap' }}>
                        <Texto peso="medio">{r.cuidador}</Texto>
                        {r.vinculo ? <Etiqueta texto={r.vinculo.toUpperCase()} tom={r.vinculo === 'pj' ? 'info' : 'neutra'} /> : null}
                      </View>
                    ),
                  },
                  { titulo: 'Previstas', prioridade: 3, celula: (r) => <Texto suave>{horasTexto(r.previstos)}</Texto> },
                  { titulo: 'Normais', prioridade: 3, celula: (r) => <Texto>{horasTexto(r.normais)}</Texto> },
                  { titulo: 'Extras', prioridade: 2, celula: (r) => <Texto>{r.extras ? horasTexto(r.extras) : '—'}</Texto> },
                  { titulo: 'Total', celula: (r) => <Texto peso="forte">{horasTexto(r.total)}</Texto> },
                  { titulo: 'Plantões', prioridade: 2, celula: (r) => <Texto>{String(r.plantoes)}</Texto> },
                  { titulo: 'Atrasos', prioridade: 2, celula: (r) => <Texto>{String(r.atrasos)}</Texto> },
                  { titulo: 'Sem fim', prioridade: 3, celula: (r) => <Texto>{String(r.semFim)}</Texto> },
                  { titulo: 'Pacientes', prioridade: 3, celula: (r) => <Texto>{String(r.pacientes)}</Texto> },
                ]}
              />
            ) : (
              <View style={{ paddingHorizontal: esp[5], paddingBottom: esp[4] }}>
                <EstadoVazio icone="relogio" titulo="Nenhum plantão" texto="Nenhum plantão começou neste período com estes filtros." />
              </View>
            )}
          </Cartao>
          <Texto suave pequeno>
            Horas extras: entrada antes do início ou saída depois do fim do turno, e somam no total. Variações de até 5 min por marcação (10 min no dia) não contam.
            Os plantões são atualizados a cada 5 minutos.
          </Texto>
        </>
      ) : null}

      {selecionado ? <DetalheDoCuidador r={selecionado} plantoes={filtrados.filter((p) => p.cuidadorId === selecionado.cuidadorId)} aoFechar={() => setAberto(null)} /> : null}
    </View>
  );
}

function PaginaDeHoras({ clinica }: { clinica: MinhaClinica }) {
  if (!clinica.tecnico && !clinica.administrativo) {
    return (
      <Pagina titulo="Horas trabalhadas">
        <EstadoVazio icone="arquivo" titulo="Sem acesso" texto="Os relatórios da clínica são do responsável técnico e do administrativo." />
      </Pagina>
    );
  }
  return (
    <Pagina titulo="Horas trabalhadas" subtitulo="Relatórios · horas dos plantões dos cuidadores">
      <HorasTrabalhadas clinica={clinica} />
    </Pagina>
  );
}

export default function TelaDeHoras() {
  return <ComClinica>{(clinica) => <PaginaDeHoras clinica={clinica} />}</ComClinica>;
}
