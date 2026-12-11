/**
 * comum.tsx — peças dos formulários do plano de cuidados no painel, iguais às
 * do app Cuidado em Dia (src/componentes/formulario-cuidado.tsx de lá):
 * "Quando acontece" (frequência, horários e por quanto tempo), interruptor,
 * chips e o histórico de alterações. Os textos vêm do próprio app (submódulo).
 */
import { useState, type ReactNode } from 'react';
import { etapasCompletas } from '@/regras/agenda/etapas-quando';
import { Pressable, Switch, Text, View } from 'react-native';

import { Campo, completarHora } from '@/componentes/ui/campo';
import { Icone } from '@/componentes/ui/icone';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { somarDias } from '@/regras/agenda/dia';
import {
  descreverRecorrencia,
  FREQUENCIAS,
  gerarHorariosACada,
  lerRecorrencia,
  normalizarRecorrencia,
  validarRecorrencia,
  type Frequencia,
  type Recorrencia,
} from '@/regras/agenda/recorrencia';
import { horaValida, NOMES_DIAS, TODOS_OS_DIAS, type DiaSemana } from '@/regras/turnos/horario';
import { t } from '@/textos';
import type { VersaoDoPlano } from '@/servidor/paciente-clinico';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio } from '@/tema/tokens';

const tx = t.cuidadoForm;

// ------------------------------------------------------------------ datas

export const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const isoParaBr = (iso: string | null | undefined) => (iso ? iso.split('-').reverse().join('/') : '');
export const brParaIso = (br: string) => {
  const m = br.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
export const lerNumero = (s: string) => {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() && Number.isFinite(n) ? n : NaN;
};

// ------------------------------------------------------------------ peças

export function Chip({ texto, selecionado, aoTocar }: { texto: string; selecionado: boolean; aoTocar: () => void }) {
  const c = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: selecionado }}
      onPress={aoTocar}
      style={{
        borderWidth: 1,
        borderColor: selecionado ? c.destaque : c.borda,
        backgroundColor: selecionado ? c.destaqueSuave : c.superficie,
        borderRadius: raio.total,
        paddingHorizontal: esp[3],
        paddingVertical: 5,
      }}>
      <Text style={{ fontFamily: fonte.textoMedio, fontSize: 13, color: selecionado ? c.destaque : c.texto }}>{texto}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>{children}</View>;
}

export function Interruptor({ rotulo, valor, aoMudar, ajuda }: { rotulo: string; valor: boolean; aoMudar: (v: boolean) => void; ajuda?: string }) {
  const c = useCores();
  return (
    <View style={{ gap: esp[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
        <Switch value={valor} onValueChange={aoMudar} accessibilityLabel={rotulo} trackColor={{ true: c.destaque, false: c.borda }} />
        <Texto peso="forte">{rotulo}</Texto>
      </View>
      {ajuda ? (
        <Texto suave pequeno>
          {ajuda}
        </Texto>
      ) : null}
    </View>
  );
}

/** Uma caixa com título, para separar partes do formulário. */
export function Bloco({ titulo, children }: { titulo?: string; children: ReactNode }) {
  const c = useCores();
  return (
    <View style={{ borderWidth: 1, borderColor: c.borda, borderRadius: raio.m, padding: esp[3], gap: esp[3] }}>
      {titulo ? <Titulo nivel={3}>{titulo}</Titulo> : null}
      {children}
    </View>
  );
}

export function Historico({ versoes }: { versoes: VersaoDoPlano[] }) {
  if (versoes.length === 0) return null;
  const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <Bloco titulo="Histórico de alterações">
      {versoes.slice(0, 15).map((v, i) => (
        <Texto key={`${v.em}-${i}`} suave pequeno>
          {quando(v.em)} · {v.autor}
          {i === versoes.length - 1 ? ' · criou' : ''}
        </Texto>
      ))}
    </Bloco>
  );
}

// ------------------------------------------------------------------ quando acontece

type ModoDoFim = 'sem' | 'data' | 'dias';
const UNIDADE_INTERVALO: Record<Frequencia, 'horas' | 'dias' | 'semanas' | 'meses'> = { pontual: 'dias', hora: 'horas', dia: 'dias', semana: 'semanas', mes: 'meses' };

export type Quando = {
  temAgenda: boolean;
  frequencia: Frequencia;
  intervalo: string;
  horarios: string[];
  dias: DiaSemana[];
  inicio: string;
  horaInicio: string;
  modoFim: ModoDoFim;
  fim: string;
  horaFim: string;
  quantosDias: string;
  /** Cuidado já salvo: as etapas preenchidas já abrem verdes. */
  salvo: boolean;
};

/** O estado do formulário a partir dos dados do cuidado (ou o padrão de um cuidado novo). */
export function quandoInicial(dados: Record<string, unknown>, opcoes: { obrigatoria?: boolean; frequencia?: Frequencia; novo: boolean }): Quando {
  const r = lerRecorrencia(dados);
  const base: Quando = {
    temAgenda: opcoes.novo || opcoes.obrigatoria === true,
    frequencia: opcoes.frequencia ?? 'dia',
    intervalo: '1',
    horarios: [],
    dias: [],
    inicio: isoParaBr(hojeIso()),
    horaInicio: '08:00',
    modoFim: 'sem',
    fim: '',
    horaFim: '',
    quantosDias: '',
    salvo: !opcoes.novo,
  };
  if (!r) return base;
  return {
    ...base,
    temAgenda: true,
    frequencia: r.frequencia,
    intervalo: String(r.intervalo),
    horarios: r.horarios,
    dias: r.dias,
    inicio: isoParaBr(r.inicio ?? hojeIso()),
    horaInicio: r.horaInicio,
    modoFim: r.fim ? 'data' : 'sem',
    fim: isoParaBr(r.fim),
    horaFim: r.horaFim ?? '',
  };
}

/** A recorrência no formato do app (null = "quando precisar") e os problemas, pelas regras do app. */
export function recorrenciaDo(q: Quando): { recorrencia: Recorrencia | null; problemas: string[] } {
  if (!q.temAgenda) return { recorrencia: null, problemas: [] };
  const inicio = brParaIso(q.inicio);
  if (!inicio) return { recorrencia: null, problemas: [t.regras.recorrencia.inicio] };
  let fim: string | null = null;
  if (q.frequencia !== 'pontual' && q.modoFim === 'data') {
    fim = brParaIso(q.fim);
    if (!fim) return { recorrencia: null, problemas: [t.regras.recorrencia.fim] };
  }
  if (q.frequencia !== 'pontual' && q.modoFim === 'dias') {
    const n = Math.round(lerNumero(q.quantosDias));
    if (!(n >= 1)) return { recorrencia: null, problemas: ['Digite por quantos dias.'] };
    fim = somarDias(inicio, n - 1);
  }
  const r = normalizarRecorrencia({
    frequencia: q.frequencia,
    inicio,
    horaInicio: q.horaInicio.trim(),
    fim,
    horaFim: q.modoFim === 'data' && q.horaFim.trim() ? q.horaFim.trim() : null,
    intervalo: Math.round(lerNumero(q.intervalo)) || 0,
    horarios: q.horarios,
    dias: q.dias,
  });
  return { recorrencia: r, problemas: validarRecorrencia(r) };
}

/**
 * Uma etapa de "Quando acontece", como no app: fechada mostra o número, o
 * título e um resumo; vermelha até ser preenchida, verde depois. Clicar abre
 * a etapa (e fecha as outras).
 */
function Etapa(props: { numero: number; titulo: string; resumo: string; aberta: boolean; completa: boolean; aoAbrir: () => void; children: ReactNode }) {
  const c = useCores();
  const cor = props.completa ? c.sucesso : c.perigo;
  return (
    <View style={{ borderWidth: 2, borderColor: cor, borderRadius: raio.m, overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: props.aberta }}
        accessibilityLabel={`${props.numero}. ${props.titulo}. ${props.completa ? tx.etapaOk : tx.etapaFalta}. ${props.resumo}`}
        onPress={props.aoAbrir}
        style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], padding: esp[3], backgroundColor: props.completa ? c.sucessoSuave : c.perigoSuave }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: cor, alignItems: 'center', justifyContent: 'center' }}>
          {props.completa ? <Icone nome="ok" cor={c.superficie} tamanho={15} /> : <Text style={{ color: c.superficie, fontFamily: fonte.textoForte, fontSize: 12 }}>{props.numero}</Text>}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: fonte.textoForte, fontSize: 14, color: cor }}>{props.titulo}</Text>
          {props.aberta ? null : (
            <Text style={{ fontFamily: fonte.texto, fontSize: 13, color: c.textoSuave }} numberOfLines={2}>
              {props.resumo}
            </Text>
          )}
        </View>
        <Icone nome={props.aberta ? 'acima' : 'abaixo'} cor={cor} tamanho={20} />
      </Pressable>
      {props.aberta ? <View style={{ gap: esp[3], padding: esp[3], backgroundColor: c.superficie }}>{props.children}</View> : null}
    </View>
  );
}

export function SecaoQuando({ q, aoMudar, frequencias = FREQUENCIAS, obrigatoria }: { q: Quando; aoMudar: (q: Quando) => void; frequencias?: readonly Frequencia[]; obrigatoria?: boolean }) {
  const c = useCores();
  const [novoHorario, setNovoHorario] = useState('');
  const [mostrarACada, setMostrarACada] = useState(false);
  const [aCadaHoras, setACadaHoras] = useState('');
  const [aPartirDe, setAPartirDe] = useState('08:00');
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<1 | 2 | 3 | null>(null);
  const [visitadas, setVisitadas] = useState<ReadonlySet<number>>(new Set());
  const usaHorarios = q.frequencia === 'dia' || q.frequencia === 'semana' || q.frequencia === 'mes';
  const soUmaVez = frequencias.length === 1 && frequencias[0] === 'pontual';
  const mudar = (p: Partial<Quando>) => aoMudar({ ...q, ...p });

  const { recorrencia, problemas } = recorrenciaDo(q);
  const resumo = !q.temAgenda ? tx.semHorarios : recorrencia && problemas.length === 0 ? tx.resumo(descreverRecorrencia(recorrencia, NOMES_DIAS)) : null;

  const completas = etapasCompletas(q);
  // Verde = preenchida e já aberta (ou vinda de um cuidado já salvo), como no app.
  const verde = (n: 1 | 2 | 3) => completas[n - 1] && (q.salvo || visitadas.has(n));
  function abrir(n: 1 | 2 | 3) {
    setAberta((a) => (a === n ? null : n));
    setVisitadas((v) => new Set([...v, n]));
  }
  const resumo1 = !q.temAgenda
    ? tx.quandoPrecisar
    : q.frequencia === 'semana'
      ? `${tx.frequenciasD.semana}: ${q.dias.map((d) => NOMES_DIAS[d]).join(', ') || '—'}`
      : tx.frequenciasD[q.frequencia];
  const resumo2 =
    q.frequencia === 'pontual' ? tx.resumoUmaVez(q.inicio, q.horaInicio) : q.frequencia === 'hora' ? tx.resumoACada(q.intervalo, q.horaInicio) : q.horarios.join(', ') || tx.nenhumHorario;
  const resumo3 = `${tx.comecaEm} ${q.inicio || '—'} · ${q.modoFim === 'sem' ? tx.semFim : q.modoFim === 'data' ? tx.ateDia(q.fim || '—') : tx.porDias(q.quantosDias || '—')}`;
  let numero = 0;

  function adicionar() {
    const h = completarHora(novoHorario);
    if (!horaValida(h)) return setErro(tx.erroHora);
    setErro(null);
    mudar({ horarios: [...new Set([...q.horarios, h])].sort() });
    setNovoHorario('');
  }

  function preencher() {
    const gerados = gerarHorariosACada(completarHora(aPartirDe), lerNumero(aCadaHoras));
    if (gerados.length === 0) return setErro(tx.erroACada);
    setErro(null);
    mudar({ horarios: gerados });
    setMostrarACada(false);
  }

  return (
    <View style={{ gap: esp[3] }}>
      <Titulo nivel={3}>{tx.quando}</Titulo>
      {resumo ? (
        <View style={{ backgroundColor: c.destaqueSuave, borderRadius: raio.m, padding: esp[3] }}>
          <Text style={{ color: c.destaque, fontFamily: fonte.textoMedio }}>{resumo}</Text>
        </View>
      ) : null}
      {aberta === null ? (
        <Texto suave pequeno>
          {tx.toqueNasEtapas.replace('Toque', 'Clique')}
        </Texto>
      ) : null}

      {soUmaVez ? null : (
        <Etapa numero={++numero} titulo={tx.q1} resumo={resumo1} aberta={aberta === 1} completa={verde(1)} aoAbrir={() => abrir(1)}>
          <Chips>
            {frequencias.map((f) => (
              <Chip
                key={f}
                texto={tx.frequenciasD[f]}
                selecionado={q.temAgenda && q.frequencia === f}
                aoTocar={() => mudar({ temAgenda: true, frequencia: f, ...(f === 'dia' || f === 'semana' ? { intervalo: '1' } : {}) })}
              />
            ))}
            {obrigatoria ? null : <Chip texto={tx.quandoPrecisar} selecionado={!q.temAgenda} aoTocar={() => mudar({ temAgenda: false })} />}
          </Chips>
          {q.temAgenda && q.frequencia === 'semana' ? (
            <Chips>
              {TODOS_OS_DIAS.map((d) => (
                <Chip key={d} texto={NOMES_DIAS[d].slice(0, 3)} selecionado={q.dias.includes(d)} aoTocar={() => mudar({ dias: q.dias.includes(d) ? q.dias.filter((x) => x !== d) : [...q.dias, d] })} />
              ))}
            </Chips>
          ) : null}
          {q.temAgenda && q.frequencia === 'mes' ? (
            <Texto suave pequeno>
              {tx.mensalAjuda}
            </Texto>
          ) : null}
          {q.temAgenda && usaHorarios ? (
            <Campo rotulo={tx.repetirACada(tx.unidades[UNIDADE_INTERVALO[q.frequencia]])} mascara="numero" value={q.intervalo} onChangeText={(intervalo) => mudar({ intervalo })} />
          ) : null}
        </Etapa>
      )}

      {q.temAgenda ? (
        <Etapa
          numero={++numero}
          titulo={q.frequencia === 'pontual' ? tx.q2UmaVez : tx.q2}
          resumo={resumo2}
          aberta={aberta === 2}
          completa={verde(2)}
          aoAbrir={() => abrir(2)}>
          {q.frequencia === 'pontual' ? (
            <View style={{ flexDirection: 'row', gap: esp[3], flexWrap: 'wrap' }}>
              <View style={{ flex: 1, minWidth: 140 }}>
                <Campo rotulo={tx.dia} mascara="data" placeholder="dd/mm/aaaa" value={q.inicio} onChangeText={(inicio) => mudar({ inicio })} />
              </View>
              <View style={{ width: 120 }}>
                <Campo rotulo={tx.hora} mascara="hora" value={q.horaInicio} onChangeText={(horaInicio) => mudar({ horaInicio })} />
              </View>
            </View>
          ) : null}
          {q.frequencia === 'hora' ? (
            <View style={{ flexDirection: 'row', gap: esp[3], flexWrap: 'wrap' }}>
              <View style={{ width: 140 }}>
                <Campo rotulo={tx.comecaAs} mascara="hora" value={q.horaInicio} onChangeText={(horaInicio) => mudar({ horaInicio })} />
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Campo rotulo={tx.aCadaQuantasHoras} mascara="numero" value={q.intervalo} onChangeText={(intervalo) => mudar({ intervalo })} />
              </View>
            </View>
          ) : null}
          {usaHorarios ? (
            <>
              <Chips>
                {q.horarios.length === 0 ? <Texto suave>{tx.nenhumHorario}</Texto> : null}
                {q.horarios.map((h) => (
                  <Chip key={h} texto={`${h}  ✕`} selecionado aoTocar={() => mudar({ horarios: q.horarios.filter((x) => x !== h) })} />
                ))}
                <Chip texto={tx.deXemX} selecionado={mostrarACada} aoTocar={() => setMostrarACada((v) => !v)} />
              </Chips>
              <Texto suave pequeno>
                {tx.tocarParaTirar}
              </Texto>
              <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'flex-end' }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Campo rotulo={tx.adicionarHorario} mascara="hora" value={novoHorario} onChangeText={setNovoHorario} onSubmitEditing={adicionar} />
                </View>
                <Chip texto={`+ ${tx.adicionar}`} selecionado={false} aoTocar={adicionar} />
              </View>
              {mostrarACada ? (
                <View style={{ gap: esp[2], borderLeftWidth: 3, borderLeftColor: c.borda, paddingLeft: esp[3] }}>
                  <View style={{ flexDirection: 'row', gap: esp[2] }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Campo rotulo={tx.aCada} placeholder="8" value={aCadaHoras} onChangeText={setACadaHoras} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Campo rotulo={tx.aPartirDe} mascara="hora" value={aPartirDe} onChangeText={setAPartirDe} />
                    </View>
                  </View>
                  <Chip texto={tx.preencher} selecionado={false} aoTocar={preencher} />
                </View>
              ) : null}
            </>
          ) : null}
          {erro ? <Texto estilo={{ color: c.perigo }}>{erro}</Texto> : null}
        </Etapa>
      ) : null}

      {q.temAgenda && q.frequencia !== 'pontual' ? (
        <Etapa numero={++numero} titulo={tx.q3} resumo={resumo3} aberta={aberta === 3} completa={verde(3)} aoAbrir={() => abrir(3)}>
          <Campo rotulo={tx.comecaEm} mascara="data" placeholder="dd/mm/aaaa" value={q.inicio} onChangeText={(inicio) => mudar({ inicio })} />
          <Chips>
            <Chip texto={tx.semFim} selecionado={q.modoFim === 'sem'} aoTocar={() => mudar({ modoFim: 'sem' })} />
            <Chip texto={tx.ateData} selecionado={q.modoFim === 'data'} aoTocar={() => mudar({ modoFim: 'data' })} />
            <Chip texto={tx.porNDias} selecionado={q.modoFim === 'dias'} aoTocar={() => mudar({ modoFim: 'dias' })} />
          </Chips>
          {q.modoFim === 'data' ? (
            <View style={{ flexDirection: 'row', gap: esp[3], flexWrap: 'wrap' }}>
              <View style={{ flex: 1, minWidth: 140 }}>
                <Campo rotulo={tx.terminaEm} mascara="data" placeholder="dd/mm/aaaa" value={q.fim} onChangeText={(fim) => mudar({ fim })} />
              </View>
              <View style={{ width: 140 }}>
                <Campo rotulo={tx.horaFim} mascara="hora" value={q.horaFim} onChangeText={(horaFim) => mudar({ horaFim })} />
              </View>
            </View>
          ) : null}
          {q.modoFim === 'dias' ? (
            <Campo
              rotulo={tx.quantosDias}
              mascara="numero"
              value={q.quantosDias}
              onChangeText={(quantosDias) => mudar({ quantosDias })}
              ajuda={recorrencia?.fim ? tx.terminaNoDia(isoParaBr(recorrencia.fim)) : undefined}
            />
          ) : null}
        </Etapa>
      ) : null}
    </View>
  );
}
