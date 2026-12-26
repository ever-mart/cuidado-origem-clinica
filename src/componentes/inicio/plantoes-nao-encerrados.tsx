/**
 * plantoes-nao-encerrados.tsx — card "Plantões não encerrados" do Início e a
 * gaveta para encerrar pelo cuidador (pedido do Everson em 25/12/2026).
 *
 * Aparece só quando há plantão aberto depois do fim do turno (com 15 minutos
 * de tolerância). O responsável técnico e o administrativo veem os da clínica;
 * o profissional, os dos pacientes dele. Encerra o técnico ou o profissional.
 *
 * O fechamento é o mesmo do app (plantao/encerrar.tsx): início e fim, resumo
 * do turno, pendências para o próximo turno, recomendações, observações,
 * revisão do relatório e confirmação. Como no app, quem encerra no lugar do
 * cuidador informa o motivo. O fim vem preenchido com o término previsto do
 * turno (no app vem "agora"): aqui o plantão pode ter ficado aberto por dias.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { CuidadorComTelefone, horario, LinkDoPaciente, TabelaOuLista, tempo } from '@/componentes/inicio/plantoes-agora';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto } from '@/componentes/ui/texto';
import type { DoseDoDia } from '@/regras/agenda/dia';
import { textoDaDose } from '@/regras/agenda/lembretes';
import { textoDoValor } from '@/regras/cuidados/medicoes';
import { problemasNaPendencia } from '@/regras/plantao/pendencias';
import { GRUPOS_RELATORIO, type Relatorio } from '@/regras/plantao/relatorio';
import { encerrarPlantao, lerPlantoesAbertos, resumoDoTurno, type NovaPendencia, type PlantaoAberto, type ResumoDoTurno } from '@/servidor/encerrar-plantao';
import { TOLERANCIA_DO_PLANTAO_MIN } from '@/servidor/plantoes-agora';
import { t } from '@/textos';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

const tx = t.plantoes;
const p2 = (n: number) => String(n).padStart(2, '0');
const dataDe = (d: Date) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
const horaDe = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

/** "25/12/2026" + "19:00" → Date; null quando não existe. */
function lerDiaEHora(data: string, hora: string): Date | null {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data);
  const h = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!d || !h || Number(h[1]) > 23 || Number(h[2]) > 59) return null;
  const r = new Date(Number(d[3]), Number(d[2]) - 1, Number(d[1]), Number(h[1]), Number(h[2]));
  return r.getDate() === Number(d[1]) && r.getMonth() === Number(d[2]) - 1 ? r : null;
}

/** Relê de tempos em tempos: a lista não tem canal ao vivo próprio para o profissional. */
const RELER_MS = 5 * 60_000;

/**
 * Os plantões que passaram do fim do turno sem encerrar. `versao`: muda quando
 * chega registro de plantão (canal ao vivo), para ler de novo. Sem a função no
 * banco, a lista fica vazia e o card não aparece.
 */
export function usePlantoesNaoEncerrados(org: string, ativo: boolean, versao: number): { lista: PlantaoAberto[]; agora: Date; recarregar: () => void } {
  const [abertos, setAbertos] = useState<PlantaoAberto[]>([]);
  const [agora, setAgora] = useState(() => new Date());
  const busca = useRef(0);
  const recarregar = useCallback(() => {
    if (!ativo) return;
    const n = ++busca.current;
    lerPlantoesAbertos(org).then(
      (l) => {
        if (n !== busca.current) return;
        setAbertos(l);
        setAgora(new Date());
      },
      () => {} // falha passageira: fica o que já estava na tela
    );
  }, [org, ativo]);
  useFocusEffect(
    useCallback(() => {
      recarregar();
      const reler = setInterval(recarregar, RELER_MS);
      return () => {
        clearInterval(reler);
        busca.current++;
      };
      // "versao" não é usada aqui dentro: só faz ler de novo.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recarregar, versao])
  );
  useEffect(() => {
    const relogio = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(relogio);
  }, []);
  const lista = useMemo(() => abertos.filter((p) => p.previstoFim.getTime() + TOLERANCIA_DO_PLANTAO_MIN * 60_000 <= agora.getTime()), [abertos, agora]);
  return { lista, agora, recarregar };
}

/** Quanto tempo passou do fim: "35 minutos", "3 h 10 min" ou "2 dias". */
function passou(p: PlantaoAberto, agora: Date): string {
  const min = Math.max(0, Math.round((agora.getTime() - p.previstoFim.getTime()) / 60_000));
  return min < 48 * 60 ? tempo(min) : `${Math.floor(min / 1440)} dias`;
}

export function CartaoPlantoesNaoEncerrados({ lista, agora, aoEncerrar }: { lista: PlantaoAberto[]; agora: Date; aoEncerrar: () => void }) {
  const [aberto, setAberto] = useState<PlantaoAberto | null>(null);
  if (lista.length === 0 && !aberto) return null;
  const acao = (p: PlantaoAberto) =>
    p.podeEncerrar ? (
      <Botao titulo="Encerrar plantão" variante="secundario" pequeno onPress={() => setAberto(p)} />
    ) : (
      <Texto suave pequeno>
        O responsável técnico ou o profissional do paciente encerra
      </Texto>
    );
  return (
    <>
      <Cartao titulo="Plantões não encerrados" acao={<Etiqueta texto={String(lista.length)} tom="perigo" />} gap={0}>
        <TabelaOuLista
          colunas={[
            { titulo: 'Paciente', flex: 1.2 },
            { titulo: 'Cuidador', flex: 1.4 },
            { titulo: 'Fim previsto', flex: 0.9 },
            { titulo: 'Passou do fim há', flex: 0.9 },
            { titulo: 'Ação', flex: 1.1 },
          ]}
          linhas={lista}
          celulas={(p) => [
            <LinkDoPaciente key="p" contrato={p.contrato} paciente={p.paciente} />,
            <CuidadorComTelefone key="c" cuidador={p.cuidador} />,
            <Texto key="f">{horario(p.previstoFim, agora)}</Texto>,
            <Etiqueta key="t" texto={passou(p, agora)} tom="perigo" />,
            <View key="a">{acao(p)}</View>,
          ]}
          pilha={(p) => (
            <>
              <LinkDoPaciente contrato={p.contrato} paciente={p.paciente} />
              <CuidadorComTelefone cuidador={p.cuidador} />
              <Texto suave pequeno>{`Fim previsto: ${horario(p.previstoFim, agora)}`}</Texto>
              <Etiqueta texto={`Passou do fim há ${passou(p, agora)}`} tom="perigo" />
              {acao(p)}
            </>
          )}
        />
      </Cartao>
      {aberto ? (
        <EncerrarPlantao
          key={aberto.chave}
          p={aberto}
          aoFechar={() => setAberto(null)}
          aoEncerrar={() => {
            setAberto(null);
            aoEncerrar();
          }}
        />
      ) : null}
    </>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  const c = useCores();
  return (
    <View style={{ gap: esp[2], paddingTop: esp[4], borderTopWidth: 1, borderTopColor: c.borda }}>
      <Texto peso="forte">{titulo}</Texto>
      {children}
    </View>
  );
}

function Resumo({ r }: { r: Relatorio }) {
  return (
    <>
      {GRUPOS_RELATORIO.map((g) => (
        <View key={g} style={{ gap: 2 }}>
          <Texto peso="medio">{tx.grupos[g]}</Texto>
          <Texto suave pequeno>
            {tx.contagem(r.indicadores[g].realizados, r.indicadores[g].naoRealizados, r.indicadores[g].pendentes)}
          </Texto>
        </View>
      ))}
      <View style={{ gap: 2 }}>
        <Texto peso="medio">{t.ocorrencias.tituloTela}</Texto>
        <Texto suave pequeno>{`${r.ocorrenciasDoTurno.length} no turno · ${r.ocorrenciasAbertas.length} ${t.ocorrencias.pendente.toLowerCase()}`}</Texto>
      </View>
    </>
  );
}

function Doses({ titulo, doses, comValor }: { titulo: string; doses: DoseDoDia[]; comValor?: boolean }) {
  if (doses.length === 0) return null;
  return (
    <View style={{ gap: esp[1] }}>
      <Texto peso="medio">{titulo}</Texto>
      {doses.map((d) => {
        const motivo = typeof d.registro?.payload.motivo === 'string' ? d.registro.payload.motivo : '';
        return (
          <Texto key={`${d.cuidadoId}|${d.marca}`} suave pequeno>
            {`${d.semHorario ? t.hoje.semHorario : d.horario} · ${textoDaDose(d)}${comValor && d.registro ? `: ${textoDoValor(d.registro.payload)}` : ''}${motivo ? ` · ${tx.motivo(motivo)}` : ''}`}
          </Texto>
        );
      })}
    </View>
  );
}

/** O que o app mostra em "Revisar o relatório", com o que foi digitado aqui. */
function Revisao({ r, novas, recomendacoes, observacoes }: { r: Relatorio; novas: NovaPendencia[]; recomendacoes: string; observacoes: string }) {
  const ocorrencias = [...new Map([...r.ocorrenciasDoTurno, ...r.ocorrenciasAbertas].map((o) => [o.id, o])).values()];
  const pendencias = [...r.pendenciasCriadas.map((p) => ({ titulo: p.titulo, descricao: p.descricao })), ...novas];
  const linhas = (titulo: string, textos: string[]) =>
    textos.length ? (
      <View style={{ gap: esp[1] }}>
        <Texto peso="medio">{titulo}</Texto>
        {textos.map((x, i) => (
          <Texto key={i} suave pequeno>
            {x}
          </Texto>
        ))}
      </View>
    ) : null;
  const vazio = !r.naoRealizados.length && !r.pendentes.length && !ocorrencias.length && !pendencias.length && !recomendacoes.trim() && !observacoes.trim() && !r.realizados.some((d) => d.categoria === 'medicao');
  return (
    <View style={{ gap: esp[3] }}>
      <Doses titulo={tx.naoRealizados} doses={r.naoRealizados} />
      <Doses titulo={tx.semRegistro} doses={r.pendentes} />
      <Doses titulo={tx.medicoes} doses={r.realizados.filter((d) => d.categoria === 'medicao')} comValor />
      {linhas(tx.ocorrenciasDoTurno, ocorrencias.map((o) => `${o.titulo} · ${o.situacao === 'pendente' ? t.ocorrencias.pendente : t.ocorrencias.atendida}`))}
      {linhas(tx.pendenciasCriadas, pendencias.map((p) => `${p.titulo}${p.descricao ? ` · ${p.descricao}` : ''}`))}
      {linhas(tx.recomendacoes, recomendacoes.trim() ? [recomendacoes.trim()] : [])}
      {linhas(tx.observacoes, observacoes.trim() ? [observacoes.trim()] : [])}
      {vazio ? <Texto suave>{tx.nada}</Texto> : null}
    </View>
  );
}

const SEM_PENDENCIA: NovaPendencia = { titulo: '', descricao: '' };

function EncerrarPlantao({ p, aoFechar, aoEncerrar }: { p: PlantaoAberto; aoFechar: () => void; aoEncerrar: () => void }) {
  const avisar = useAvisos();
  const [resumo, setResumo] = useState<ResumoDoTurno | null | undefined>(undefined);
  const [erroDoResumo, setErroDoResumo] = useState<string | null>(null);
  const [data, setData] = useState(dataDe(p.previstoFim));
  const [hora, setHora] = useState(horaDe(p.previstoFim));
  const [motivo, setMotivo] = useState('');
  const [recomendacoes, setRecomendacoes] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [pendencias, setPendencias] = useState<NovaPendencia[]>([]);
  const [nova, setNova] = useState<NovaPendencia | null>(null);
  const [erroDaPendencia, setErroDaPendencia] = useState<string | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    resumoDoTurno(p).then(
      (r) => vivo && setResumo(r),
      (e: unknown) => vivo && (setResumo(null), setErroDoResumo(e instanceof Error ? e.message : String(e)))
    );
    return () => {
      vivo = false;
    };
  }, [p]);

  const fim = lerDiaEHora(data, hora);
  const regras = t.regras.plantao;
  const problemaDoFim = (): string | null => {
    if (!fim) return regras.fimInvalido;
    // A entrada tem segundos; o campo só tem minutos.
    if (fim.getTime() + 59_999 < p.entrada.getTime()) return regras.fimAntesDoInicio;
    if (fim.getTime() > Date.now() + 5 * 60_000) return regras.fimNoFuturo;
    return null;
  };

  function guardarPendencia() {
    if (!nova) return;
    const problemas = problemasNaPendencia(nova);
    if (problemas.length) return setErroDaPendencia(problemas.join(' '));
    setPendencias([...pendencias, { titulo: nova.titulo.trim(), descricao: nova.descricao.trim() }]);
    setNova(null);
    setErroDaPendencia(null);
  }

  function pedirConfirmacao() {
    const problema = problemaDoFim() ?? (motivo.trim() ? null : regras.motivoForcado) ?? (nova && (nova.titulo.trim() || nova.descricao.trim()) ? 'Adicione ou cancele a pendência que está sendo escrita.' : null);
    setErro(problema);
    setConfirmando(!problema);
  }

  async function confirmar() {
    const problema = problemaDoFim();
    if (problema || !fim) return setErro(problema);
    setSalvando(true);
    setErro(null);
    try {
      await encerrarPlantao(p, { fim: fim < p.entrada ? p.entrada : fim, motivo, recomendacoes, observacoes, pendencias });
      avisar(`Plantão de ${p.cuidador.nome} encerrado.`, 'sucesso');
      aoEncerrar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setConfirmando(false);
    } finally {
      setSalvando(false);
    }
  }

  const jaCriadas = resumo?.relatorio.pendenciasCriadas.filter((x) => x.plantaoId === p.id) ?? [];
  const agora = new Date();
  // Mudou algo depois de pedir a confirmação: confirma de novo.
  const mudar = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setConfirmando(false);
  };

  return (
    <Gaveta
      aberta
      titulo={tx.tituloEncerrar}
      subtitulo={`${p.paciente} · ${p.cuidador.nome}`}
      aoFechar={aoFechar}
      rodape={
        confirmando ? (
          <>
            {/* No rodapé, para aparecer em qualquer altura da rolagem. */}
            <View style={{ width: '100%' }}>
              <Faixa tom="atencao" texto={`${tx.confirmarTitulo} ${tx.confirmarTexto}`} />
            </View>
            <Botao titulo={t.comum.cancelar} variante="secundario" desabilitado={salvando} onPress={() => setConfirmando(false)} />
            <Botao titulo={tx.confirmarForcar} variante="perigo" ocupado={salvando} onPress={() => void confirmar()} />
          </>
        ) : (
          <>
            {erro ? (
              <View style={{ width: '100%' }}>
                <Faixa tom="perigo" texto={erro} />
              </View>
            ) : null}
            <Botao titulo={t.comum.cancelar} variante="secundario" onPress={aoFechar} />
            <Botao titulo={tx.encerrar} onPress={pedirConfirmacao} />
          </>
        )
      }>
      <View style={{ gap: esp[2] }}>
        <Texto>{`Turno: ${horario(p.previstoInicio, agora)} às ${horario(p.previstoFim, agora)}`}</Texto>
        <Texto>{`Início do plantão: ${horario(p.entrada, agora)}`}</Texto>
        <View style={{ flexDirection: 'row', gap: esp[3] }}>
          <View style={{ flex: 1.4 }}>
            <Campo rotulo={tx.fimDoPlantao} mascara="data" placeholder="dd/mm/aaaa" value={data} onChangeText={mudar(setData)} />
          </View>
          <View style={{ flex: 1 }}>
            <Campo rotulo="Hora" mascara="hora" value={hora} onChangeText={mudar(setHora)} />
          </View>
        </View>
        <Texto suave pequeno>
          As horas do cuidador são contadas até aqui. Já vem o fim previsto do turno; confirme com o cuidador se ele saiu em outro horário.
        </Texto>
      </View>

      <Bloco titulo={tx.resumo}>
        {resumo === undefined ? <Esqueleto linhas={4} /> : resumo ? <Resumo r={resumo.relatorio} /> : <Faixa tom="atencao" texto={erroDoResumo ?? 'Não foi possível montar o resumo deste turno.'} />}
      </Bloco>

      <Bloco titulo={tx.pendenciasTitulo}>
        {jaCriadas.length + pendencias.length === 0 && !nova ? <Texto suave>{tx.nada}</Texto> : null}
        {jaCriadas.map((x) => (
          <Texto key={x.id}>{`• ${x.titulo}`}</Texto>
        ))}
        {pendencias.map((x, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
            <Texto estilo={{ flex: 1 }}>{`• ${x.titulo}`}</Texto>
            <Botao titulo="Tirar" variante="discreto" pequeno onPress={() => mudar(setPendencias)(pendencias.filter((_, j) => j !== i))} />
          </View>
        ))}
        {nova ? (
          <View style={{ gap: esp[2] }}>
            <Campo rotulo={tx.tituloCampo} placeholder={tx.exTitulo} maxLength={120} value={nova.titulo} onChangeText={(titulo) => setNova({ ...nova, titulo })} erro={erroDaPendencia} />
            <Campo rotulo={tx.descricaoCampo} multiline maxLength={2000} value={nova.descricao} onChangeText={(descricao) => setNova({ ...nova, descricao })} />
            <View style={{ flexDirection: 'row', gap: esp[2] }}>
              <Botao titulo="Adicionar" pequeno onPress={guardarPendencia} />
              <Botao titulo={t.comum.cancelar} variante="secundario" pequeno onPress={() => (setNova(null), setErroDaPendencia(null))} />
            </View>
          </View>
        ) : (
          <Botao titulo={tx.criarPendencia} icone="mais" variante="secundario" pequeno onPress={() => (setNova(SEM_PENDENCIA), setConfirmando(false))} />
        )}
      </Bloco>

      <Bloco titulo="Fechamento">
        <Campo rotulo={tx.motivoForcar} placeholder="Ex.: o cuidador esqueceu de encerrar" multiline maxLength={500} value={motivo} onChangeText={mudar(setMotivo)} />
        <Campo rotulo={tx.recomendacoesCampo} placeholder={tx.exRecomendacoes} multiline maxLength={4000} value={recomendacoes} onChangeText={mudar(setRecomendacoes)} style={{ minHeight: 72 }} />
        <Campo rotulo={tx.observacoesCampo} multiline maxLength={4000} value={observacoes} onChangeText={mudar(setObservacoes)} style={{ minHeight: 56 }} />
      </Bloco>

      {resumo ? (
        <View style={{ gap: esp[3] }}>
          <Botao titulo={revisando ? 'Esconder o relatório' : tx.revisar} icone="arquivo" variante="secundario" onPress={() => setRevisando(!revisando)} />
          {revisando ? <Revisao r={resumo.relatorio} novas={pendencias} recomendacoes={recomendacoes} observacoes={observacoes} /> : null}
        </View>
      ) : null}
    </Gaveta>
  );
}
