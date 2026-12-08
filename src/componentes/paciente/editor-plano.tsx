/**
 * editor-plano.tsx — gavetas para criar e mudar o plano de cuidados no painel
 * (etapa 5): medicamento, medição, procedimento, atividade, consulta, controle
 * diário e turno.
 *
 * Os dados ficam no MESMO formato do app e passam pelas MESMAS validações
 * (regras do submódulo vendor/cuidado-em-dia). Mudar um cuidado guarda uma
 * nova "fotografia" (evento cuidado_salvo); o que o app guardou e o painel não
 * mostra (ex.: o estoque) é mantido.
 */
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { lerRecorrencia, normalizarRecorrencia, validarRecorrencia, type Recorrencia } from '@/regras/agenda/recorrencia';
import { payloadDoCuidado, payloadDoTurno, validarDadosDoCuidado } from '@/regras/cadastros/fotografia';
import { lerDadosControle, TIPOS_CONTROLE_NOVOS, type TipoControle } from '@/regras/cuidados/controles';
import { lerQuantidade, textoDaDose, UNIDADES_MEDICAMENTO, type UnidadeMedicamento } from '@/regras/cuidados/estoque';
import { MODELOS_DE_MEDICAO, modeloDe, tipoDaMedicao, type TipoMedicao } from '@/regras/cuidados/medicoes';
import { NOMES_CATEGORIAS, type CategoriaCuidado } from '@/regras/cuidados/tipos';
import { NOMES_DIAS, TODOS_OS_DIAS, type DiaSemana } from '@/regras/turnos/horario';
import { validarTurno } from '@/regras/turnos/validacao';
import { t } from '@/textos';
import { gravarNoPlano, type CuidadoDoPlano, type TurnoDoPlano } from '@/servidor/paciente-clinico';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export type Edicao =
  | { tipo: 'cuidado'; cuidado?: CuidadoDoPlano; categoria?: CategoriaCuidado }
  | { tipo: 'turno'; turno?: TurnoDoPlano };

const CATEGORIAS: CategoriaCuidado[] = ['medicamento', 'medicao', 'procedimento', 'atividade', 'consulta', 'controle_diario'];
const NOMES_UNIDADE: Record<UnidadeMedicamento, string> = { cp: 'comprimido', ml: 'mL', g: 'g (aplicação)', gotas: 'gotas' };
const SIGLA_DIA: Record<DiaSemana, string> = { 0: 'Dom', 1: 'Seg', 2: 'Ter', 3: 'Qua', 4: 'Qui', 5: 'Sex', 6: 'Sáb' };

type Modo = 'diario' | 'semanal' | 'horas' | 'uma_vez' | 'se_necessario';
const MODOS: { rotulo: string; valor: Modo }[] = [
  { rotulo: 'Todos os dias', valor: 'diario' },
  { rotulo: 'Dias da semana', valor: 'semanal' },
  { rotulo: 'A cada X horas', valor: 'horas' },
  { rotulo: 'Uma vez', valor: 'uma_vez' },
  { rotulo: 'Se necessário', valor: 'se_necessario' },
];

const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const isoParaBr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');
const brParaIso = (br: string) => {
  const m = br.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
const numeroOuNulo = (s: string) => (s.trim() === '' ? null : lerQuantidade(s));

/** Os campos de "quando" (recorrência), no formato do app. */
type Quando = { modo: Modo; horarios: string; dias: DiaSemana[]; intervalo: string; inicio: string; hora: string };

function quandoInicial(r: Recorrencia | null, categoria: CategoriaCuidado): Quando {
  const base: Quando = { modo: categoria === 'consulta' ? 'uma_vez' : 'diario', horarios: '08:00', dias: [1, 2, 3, 4, 5], intervalo: '6', inicio: isoParaBr(hojeIso()), hora: '08:00' };
  if (!r) return categoria === 'medicamento' || categoria === 'medicao' ? base : { ...base, modo: categoria === 'consulta' ? 'uma_vez' : 'se_necessario' };
  const inicio = isoParaBr(r.inicio ?? hojeIso());
  if (r.frequencia === 'pontual') return { ...base, modo: 'uma_vez', inicio, hora: r.horaInicio };
  if (r.frequencia === 'hora') return { ...base, modo: 'horas', inicio, hora: r.horaInicio, intervalo: String(r.intervalo) };
  return { ...base, modo: r.frequencia === 'semana' ? 'semanal' : 'diario', horarios: r.horarios.join(', '), dias: r.dias.length ? r.dias : base.dias, inicio };
}

/** Monta a recorrência do app; null = "se necessário" (sem horário). */
function montarRecorrencia(q: Quando, anterior: Recorrencia | null): { r: Recorrencia | null; problemas: string[] } {
  if (q.modo === 'se_necessario') return { r: null, problemas: [] };
  const inicio = brParaIso(q.inicio);
  if (!inicio) return { r: null, problemas: ['Data de início inválida (dd/mm/aaaa).'] };
  const horarios = q.horarios.split(/[,;\s]+/).filter(Boolean);
  const r = normalizarRecorrencia({
    frequencia: q.modo === 'uma_vez' ? 'pontual' : q.modo === 'horas' ? 'hora' : q.modo === 'semanal' ? 'semana' : 'dia',
    inicio,
    horaInicio: q.modo === 'uma_vez' || q.modo === 'horas' ? q.hora.trim() : (horarios[0] ?? ''),
    fim: anterior?.fim ?? null,
    horaFim: anterior?.horaFim ?? null,
    intervalo: q.modo === 'horas' ? Number(q.intervalo) : 1,
    horarios,
    dias: q.dias,
  });
  return { r, problemas: validarRecorrencia(r) };
}

function CamposDoQuando({ q, aoMudar, categoria }: { q: Quando; aoMudar: (q: Quando) => void; categoria: CategoriaCuidado }) {
  const modos = categoria === 'consulta' ? MODOS.filter((m) => m.valor === 'uma_vez') : MODOS;
  return (
    <View style={{ gap: esp[3] }}>
      <Titulo nivel={3}>Quando</Titulo>
      <Filtros opcoes={modos} valor={q.modo} aoEscolher={(modo) => aoMudar({ ...q, modo })} />
      {q.modo === 'diario' || q.modo === 'semanal' ? (
        <Campo rotulo="Horários" ajuda="Separados por vírgula. Ex.: 08:00, 20:00" value={q.horarios} onChangeText={(horarios) => aoMudar({ ...q, horarios })} />
      ) : null}
      {q.modo === 'semanal' ? (
        <Filtros
          opcoes={TODOS_OS_DIAS.map((d) => ({ rotulo: `${q.dias.includes(d) ? '✓ ' : ''}${SIGLA_DIA[d]}`, valor: String(d) }))}
          valor={''}
          aoEscolher={(v) => {
            const d = Number(v) as DiaSemana;
            aoMudar({ ...q, dias: q.dias.includes(d) ? q.dias.filter((x) => x !== d) : [...q.dias, d] });
          }}
        />
      ) : null}
      {q.modo === 'horas' ? (
        <Campo rotulo="A cada quantas horas" mascara="numero" value={q.intervalo} onChangeText={(intervalo) => aoMudar({ ...q, intervalo })} />
      ) : null}
      {q.modo === 'horas' || q.modo === 'uma_vez' ? (
        <Campo rotulo={q.modo === 'uma_vez' ? 'Hora' : 'Primeira hora'} placeholder="HH:MM" value={q.hora} onChangeText={(hora) => aoMudar({ ...q, hora })} />
      ) : null}
      {q.modo !== 'se_necessario' ? (
        <Campo rotulo={q.modo === 'uma_vez' ? 'Data' : 'A partir de'} mascara="data" placeholder="dd/mm/aaaa" value={q.inicio} onChangeText={(inicio) => aoMudar({ ...q, inicio })} />
      ) : (
        <Texto suave pequeno>
          Sem horário: aparece no app em &quot;Sem horário definido&quot; e é registrado quando for preciso.
        </Texto>
      )}
    </View>
  );
}

export function EditorDeCuidado({
  paciente,
  edicao,
  aoFechar,
  aoSalvar,
}: {
  paciente: PacienteDetalhado;
  edicao: Extract<Edicao, { tipo: 'cuidado' }>;
  aoFechar: () => void;
  aoSalvar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const antigo = edicao.cuidado ?? null;
  const d0 = antigo?.dados ?? {};
  const [categoria, setCategoria] = useState<CategoriaCuidado>(antigo?.categoria ?? edicao.categoria ?? 'medicamento');
  const [titulo, setTitulo] = useState(antigo?.titulo ?? ((antigo?.categoria ?? edicao.categoria) === 'medicao' ? modeloDe('pressao').nome : ''));
  // Medicamento
  const [quantidade, setQuantidade] = useState(typeof d0.quantidadeDose === 'number' ? String(d0.quantidadeDose).replace('.', ',') : '1');
  const [unidade, setUnidade] = useState<UnidadeMedicamento>((d0.unidade as UnidadeMedicamento) ?? 'cp');
  const [via, setVia] = useState(typeof d0.via === 'string' ? d0.via : 'oral');
  const [observacoes, setObservacoes] = useState(typeof d0.observacoes === 'string' ? d0.observacoes : '');
  // Medição
  // Medição nova começa em Pressão arterial, com a unidade e a faixa sugeridas pelo app.
  const tipo0: TipoMedicao = antigo ? tipoDaMedicao(d0) : 'pressao';
  const modelo0 = modeloDe(tipo0);
  const [tipoMedicao, setTipoMedicao] = useState<TipoMedicao>(tipo0);
  const [unidadeMedicao, setUnidadeMedicao] = useState(antigo && typeof d0.unidade === 'string' ? d0.unidade : modelo0.unidade);
  const [refMin, setRefMin] = useState(
    antigo ? (typeof d0.referenciaMinima === 'number' ? String(d0.referenciaMinima) : '') : modelo0.faixa?.minima != null ? String(modelo0.faixa.minima) : ''
  );
  const [refMax, setRefMax] = useState(
    antigo ? (typeof d0.referenciaMaxima === 'number' ? String(d0.referenciaMaxima) : '') : modelo0.faixa?.maxima != null ? String(modelo0.faixa.maxima) : ''
  );
  // Outros
  const [instrucoes, setInstrucoes] = useState(typeof d0.instrucoes === 'string' ? d0.instrucoes : '');
  const [tipoControle, setTipoControle] = useState<TipoControle>(lerDadosControle(d0)?.tipo ?? 'diurese');
  // Quando
  const [quando, setQuando] = useState<Quando>(quandoInicial(lerRecorrencia(d0), antigo?.categoria ?? edicao.categoria ?? 'medicamento'));
  const [problemas, setProblemas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  function escolherMedicao(tipo: TipoMedicao) {
    const m = modeloDe(tipo);
    setTipoMedicao(tipo);
    setUnidadeMedicao(m.unidade);
    setRefMin(m.faixa?.minima != null ? String(m.faixa.minima) : '');
    setRefMax(m.faixa?.maxima != null ? String(m.faixa.maxima) : '');
    if (!titulo.trim() || MODELOS_DE_MEDICAO.some((x) => x.nome === titulo)) setTitulo(tipo === 'outro' ? '' : m.nome);
  }

  async function salvar(ativo: boolean) {
    // Os dados que o app guardou e o painel não mostra (ex.: estoque) ficam.
    const dados: Record<string, unknown> = { ...d0 };
    delete dados.agenda; // formato antigo: a recorrência nova substitui
    let nome = titulo.trim();
    const erros: string[] = [];

    if (categoria === 'controle_diario') {
      const anterior = lerDadosControle(d0);
      Object.assign(dados, {
        tipo: tipoControle,
        inicio: anterior?.inicio ?? hojeIso(),
        fim: anterior?.fim ?? null,
        referenciaMinima: anterior?.referenciaMinima ?? null,
        referenciaMaxima: anterior?.referenciaMaxima ?? null,
        ...(instrucoes.trim() ? { instrucoes: instrucoes.trim() } : {}),
      });
      if (!instrucoes.trim()) delete dados.instrucoes;
      delete dados.recorrencia;
      if (tipoControle !== 'outro') nome = t.controles.nomes[tipoControle];
    } else {
      const { r, problemas: pr } = montarRecorrencia(quando, lerRecorrencia(d0));
      erros.push(...pr);
      if (r) dados.recorrencia = r;
      else delete dados.recorrencia;
      if (categoria === 'medicamento') {
        const q = lerQuantidade(quantidade);
        if (q === null || q <= 0) erros.push('Quantidade por dose inválida.');
        else Object.assign(dados, { quantidadeDose: q, unidade, dose: textoDaDose(q, unidade) });
        dados.via = via.trim();
        if (observacoes.trim()) dados.observacoes = observacoes.trim();
        else delete dados.observacoes;
      } else if (categoria === 'medicao') {
        Object.assign(dados, { tipo: tipoMedicao, unidade: unidadeMedicao.trim(), referenciaMinima: numeroOuNulo(refMin), referenciaMaxima: numeroOuNulo(refMax) });
        if (tipoMedicao === 'pressao' && dados.referenciaDiastolicaMinima === undefined) {
          const f = modeloDe('pressao').faixaDiastolica;
          Object.assign(dados, { referenciaDiastolicaMinima: f?.minima ?? null, referenciaDiastolicaMaxima: f?.maxima ?? null });
        }
        if (instrucoes.trim()) dados.instrucoes = instrucoes.trim();
        else delete dados.instrucoes;
      } else {
        if (instrucoes.trim()) dados.instrucoes = instrucoes.trim();
        else delete dados.instrucoes;
      }
    }
    erros.push(...validarDadosDoCuidado({ categoria, titulo: nome, dados }));
    setProblemas(erros);
    if (erros.length) return;
    if (!paciente.pessoa) return setProblemas(['Paciente sem cadastro aberto para a clínica.']);

    setOcupado(true);
    try {
      const registroId = antigo?.registroId ?? Crypto.randomUUID();
      await gravarNoPlano(paciente.pessoa, 'cuidado_salvo', payloadDoCuidado(registroId, { categoria, titulo: nome, dados, ativo }));
      avisar(!antigo ? `${nome} entrou no plano de cuidados.` : ativo ? `${nome} foi atualizado.` : `${nome} foi suspenso.`);
      await aoSalvar();
    } catch (e) {
      setProblemas([e instanceof Error ? e.message : String(e)]);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Gaveta
      aberta
      titulo={antigo ? antigo.titulo : `Novo: ${NOMES_CATEGORIAS[categoria].toLowerCase()}`}
      subtitulo="Plano de cuidados · os mesmos campos do app"
      aoFechar={aoFechar}
      rodape={
        <>
          {antigo ? (
            <Botao titulo={antigo.ativo ? 'Suspender' : 'Reativar'} variante="secundario" ocupado={ocupado} onPress={() => void salvar(!antigo.ativo)} />
          ) : null}
          <Botao titulo="Cancelar" variante="secundario" onPress={aoFechar} />
          <Botao titulo="Salvar" ocupado={ocupado} onPress={() => void salvar(antigo?.ativo ?? true)} />
        </>
      }>
      {!antigo ? (
        <Filtros
          opcoes={CATEGORIAS.map((c) => ({ rotulo: NOMES_CATEGORIAS[c], valor: c }))}
          valor={categoria}
          aoEscolher={(c) => {
            setCategoria(c);
            setQuando(quandoInicial(null, c));
            if (c === 'medicao') escolherMedicao(tipoMedicao);
          }}
        />
      ) : null}

      {categoria === 'medicao' ? (
        <>
          <Filtros opcoes={MODELOS_DE_MEDICAO.map((m) => ({ rotulo: m.nome, valor: m.tipo }))} valor={tipoMedicao} aoEscolher={escolherMedicao} />
          <Campo rotulo="Nome" value={titulo} onChangeText={setTitulo} />
          <Campo rotulo="Unidade" value={unidadeMedicao} onChangeText={setUnidadeMedicao} />
          <View style={{ flexDirection: 'row', gap: esp[3] }}>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Referência mínima" value={refMin} onChangeText={setRefMin} />
            </View>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Referência máxima" value={refMax} onChangeText={setRefMax} />
            </View>
          </View>
          <Texto suave pequeno>
            A referência só informa (não bloqueia nem alerta), como no app.
          </Texto>
        </>
      ) : categoria === 'controle_diario' ? (
        <>
          <Filtros
            opcoes={TIPOS_CONTROLE_NOVOS.map((x) => ({ rotulo: t.controles.nomes[x], valor: x }))}
            valor={tipoControle}
            aoEscolher={setTipoControle}
          />
          {tipoControle === 'outro' ? <Campo rotulo="Nome do controle" value={titulo} onChangeText={setTitulo} /> : null}
        </>
      ) : (
        <Campo rotulo={categoria === 'medicamento' ? 'Medicamento (nome e concentração)' : 'Nome'} placeholder={categoria === 'medicamento' ? 'ex.: Losartana 50 mg' : ''} value={titulo} onChangeText={setTitulo} />
      )}

      {categoria === 'medicamento' ? (
        <>
          <View style={{ flexDirection: 'row', gap: esp[3] }}>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Quantidade por dose" value={quantidade} onChangeText={setQuantidade} />
            </View>
            <View style={{ flex: 2 }}>
              <Campo rotulo="Via" value={via} onChangeText={setVia} />
            </View>
          </View>
          <Filtros opcoes={UNIDADES_MEDICAMENTO.map((u) => ({ rotulo: NOMES_UNIDADE[u], valor: u }))} valor={unidade} aoEscolher={setUnidade} />
          <Campo rotulo="Observações (opcional)" placeholder="ex.: depois do café" value={observacoes} onChangeText={setObservacoes} />
        </>
      ) : (
        <Campo rotulo="Instruções para a equipe (opcional)" value={instrucoes} onChangeText={setInstrucoes} />
      )}

      {categoria !== 'controle_diario' ? (
        <CamposDoQuando q={quando} aoMudar={setQuando} categoria={categoria} />
      ) : (
        <Texto suave pequeno>
          {t.outroCuidado.controleAjuda}
        </Texto>
      )}

      {problemas.length ? <Faixa tom="perigo" texto={problemas.join(' ')} /> : null}
      <Texto suave pequeno>
        O que mudar aqui aparece no celular da equipe na próxima sincronização. Fica nos Registros (filtro &quot;Plano&quot;), com quem fez e quando.
      </Texto>
    </Gaveta>
  );
}

export function EditorDeTurno({
  paciente,
  turno,
  aoFechar,
  aoSalvar,
}: {
  paciente: PacienteDetalhado;
  turno: TurnoDoPlano | null;
  aoFechar: () => void;
  aoSalvar: () => Promise<void>;
}) {
  const c = useCores();
  const avisar = useAvisos();
  const [inicio, setInicio] = useState(turno?.horaInicio ?? '07:00');
  const [duracao, setDuracao] = useState(turno ? String(turno.duracaoHoras).replace('.', ',') : '12');
  const [quantos, setQuantos] = useState(String(turno?.qtdCuidadores ?? 1));
  const [dias, setDias] = useState<DiaSemana[]>(turno?.diasSemana ?? [1, 2, 3, 4, 5]);
  const [problemas, setProblemas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  async function salvar(opcoes: { ativo: boolean; excluido?: boolean }) {
    const dados = { horaInicio: inicio.trim(), duracaoHoras: lerQuantidade(duracao) ?? -1, qtdCuidadores: Number(quantos), diasSemana: dias };
    const erros = validarTurno(dados);
    setProblemas(erros);
    if (erros.length || !paciente.pessoa) return;
    setOcupado(true);
    try {
      await gravarNoPlano(paciente.pessoa, 'turno_salvo', payloadDoTurno(turno?.registroId ?? Crypto.randomUUID(), { ...dados, ...opcoes }));
      avisar(opcoes.excluido ? 'Turno excluído. Os plantões feitos nele continuam guardados.' : turno ? 'Turno atualizado.' : 'Turno criado.');
      await aoSalvar();
    } catch (e) {
      setProblemas([e instanceof Error ? e.message : String(e)]);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Gaveta
      aberta
      titulo={turno ? 'Editar turno' : 'Novo turno'}
      subtitulo="Plano de cuidados · turnos da equipe"
      aoFechar={aoFechar}
      rodape={
        <>
          {turno && !excluindo ? <Botao titulo="Excluir" variante="secundario" onPress={() => setExcluindo(true)} /> : null}
          <Botao titulo="Cancelar" variante="secundario" onPress={aoFechar} />
          <Botao titulo="Salvar" ocupado={ocupado} onPress={() => void salvar({ ativo: turno?.ativo ?? true })} />
        </>
      }>
      <View style={{ flexDirection: 'row', gap: esp[3] }}>
        <View style={{ flex: 1 }}>
          <Campo rotulo="Começa às" placeholder="HH:MM" value={inicio} onChangeText={setInicio} />
        </View>
        <View style={{ flex: 1 }}>
          <Campo rotulo="Duração (horas)" value={duracao} onChangeText={setDuracao} />
        </View>
      </View>
      <Campo rotulo="Quantos cuidadores ao mesmo tempo" mascara="numero" value={quantos} onChangeText={setQuantos} />
      <Titulo nivel={3}>Dias</Titulo>
      <Filtros
        opcoes={TODOS_OS_DIAS.map((d) => ({ rotulo: `${dias.includes(d) ? '✓ ' : ''}${NOMES_DIAS[d]}`, valor: String(d) }))}
        valor={''}
        aoEscolher={(v) => {
          const d = Number(v) as DiaSemana;
          setDias((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]));
        }}
      />
      {excluindo ? (
        <Faixa tom="atencao" texto="Excluir este turno? Ele some das listas; os plantões e registros feitos nele continuam guardados.">
          <View style={{ flexDirection: 'row', gap: esp[2] }}>
            <Botao titulo="Voltar" variante="secundario" pequeno onPress={() => setExcluindo(false)} />
            <Botao titulo="Excluir o turno" variante="perigo" pequeno ocupado={ocupado} onPress={() => void salvar({ ativo: false, excluido: true })} />
          </View>
        </Faixa>
      ) : null}
      {problemas.length ? <Faixa tom="perigo" texto={problemas.join(' ')} /> : null}
      <Texto suave pequeno estilo={{ color: c.textoSuave }}>
        Os turnos organizam os plantões dos cuidadores no app.
      </Texto>
    </Gaveta>
  );
}
