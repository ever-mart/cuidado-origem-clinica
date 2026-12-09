/**
 * editor-plano.tsx — abre o formulário certo do plano de cuidados (etapa 5):
 * medicamento, medição, atividade, procedimento, consulta, controle diário
 * (plano/formularios.tsx, iguais às telas do app) ou turno.
 */
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { View } from 'react-native';

import { EditorMedicamento, EditorMedicao, EditorOutro } from '@/componentes/paciente/plano/formularios';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo, completarHora } from '@/componentes/ui/campo';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { payloadDoTurno } from '@/regras/cadastros/fotografia';
import { lerQuantidade, type SituacaoDoEstoque } from '@/regras/cuidados/estoque';
import type { CategoriaCuidado } from '@/regras/cuidados/tipos';
import { NOMES_DIAS, TODOS_OS_DIAS, type DiaSemana } from '@/regras/turnos/horario';
import { validarTurno } from '@/regras/turnos/validacao';
import { gravarNoPlano, type CuidadoDoPlano, type TurnoDoPlano, type VersaoDoPlano } from '@/servidor/paciente-clinico';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export type Edicao = { tipo: 'cuidado'; categoria: CategoriaCuidado; cuidado?: CuidadoDoPlano } | { tipo: 'turno'; turno?: TurnoDoPlano };

export function EditorDeCuidado(props: {
  paciente: PacienteDetalhado;
  edicao: Extract<Edicao, { tipo: 'cuidado' }>;
  historico: VersaoDoPlano[];
  estoque: SituacaoDoEstoque | null;
  aoFechar: () => void;
  aoSalvar: () => Promise<void>;
}) {
  const comuns = { paciente: props.paciente, cuidado: props.edicao.cuidado ?? null, historico: props.historico, aoFechar: props.aoFechar, aoSalvar: props.aoSalvar };
  const categoria = props.edicao.cuidado?.categoria ?? props.edicao.categoria;
  if (categoria === 'medicamento') return <EditorMedicamento {...comuns} estoqueAtual={props.estoque} />;
  if (categoria === 'medicao') return <EditorMedicao {...comuns} />;
  return <EditorOutro {...comuns} categoria={categoria} />;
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
    const dados = { horaInicio: completarHora(inicio), duracaoHoras: lerQuantidade(duracao) ?? -1, qtdCuidadores: Number(quantos), diasSemana: dias };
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
          <Campo rotulo="Começa às" mascara="hora" value={inicio} onChangeText={setInicio} />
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
