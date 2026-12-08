/**
 * aba-plano.tsx — página do paciente → Plano de cuidados (etapa 5).
 *
 * Medicamentos, outros cuidados e turnos, na versão que vale (mesmas regras do
 * app). Quem muda são os profissionais da equipe do paciente (Corresponsáveis):
 * aqui ou no app, é o mesmo plano. O técnico e os cuidadores só veem.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { EditorDeCuidado, EditorDeTurno, type Edicao } from '@/componentes/paciente/editor-plano';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Icone } from '@/componentes/ui/icone';
import { DuasColunas } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import { descreverRecorrencia, lerRecorrencia } from '@/regras/agenda/recorrencia';
import { NOMES_CATEGORIAS } from '@/regras/cuidados/tipos';
import { NOMES_DIAS, normalizarDias, type DiaSemana } from '@/regras/turnos/horario';
import { planoDoPaciente, type CuidadoDoPlano, type PlanoDeCuidados, type TurnoDoPlano } from '@/servidor/paciente-clinico';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

const SIGLA: Record<DiaSemana, string> = { 0: 'dom.', 1: 'seg.', 2: 'ter.', 3: 'qua.', 4: 'qui.', 5: 'sex.', 6: 'sáb.' };

function quandoDoCuidado(c: CuidadoDoPlano): string {
  const r = lerRecorrencia(c.dados);
  if (!r) return c.categoria === 'controle_diario' ? 'quando acontecer' : 'se necessário';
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
    const ref = min !== null || max !== null ? `referência ${min ?? '—'} a ${max ?? '—'}` : '';
    return [typeof d.unidade === 'string' ? d.unidade : '', ref].filter(Boolean).join(' · ');
  }
  return typeof d.instrucoes === 'string' ? d.instrucoes : '';
}

export function horarioDoTurno(t: TurnoDoPlano): string {
  const [h, m] = t.horaInicio.split(':').map(Number);
  const fim = (h * 60 + m + Math.round(t.duracaoHoras * 60)) % (24 * 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.horaInicio}–${p(Math.floor(fim / 60))}:${p(fim % 60)}`;
}

export function diasDoTurno(dias: DiaSemana[]): string {
  const n = normalizarDias(dias);
  if (n.length === 7) return 'Todos os dias';
  if (n.join() === '1,2,3,4,5') return 'Seg. a sex.';
  if (n.join() === '0,6') return 'Sáb. e dom.';
  return n.map((d) => SIGLA[d]).join(', ');
}

export function AbaPlano({ p }: { p: PacienteDetalhado }) {
  const c = useCores();
  const [plano, setPlano] = useState<PlanoDeCuidados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const podeEditar = p.meuPapel === 'responsavel' && (p.estado === 'ativo' || p.estado === 'em_aviso');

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

  if (!plano) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}</Cartao>;

  const ativos = (x: CuidadoDoPlano) => x.ativo;
  const medicamentos = plano.cuidados.filter((x) => x.categoria === 'medicamento');
  const outros = plano.cuidados.filter((x) => x.categoria !== 'medicamento');
  const abrir = (x: CuidadoDoPlano) => podeEditar && setEdicao({ tipo: 'cuidado', cuidado: x });

  const tabela = (lista: CuidadoDoPlano[], primeira: string) => (
    <Tabela
      colunas={[
        {
          titulo: primeira,
          peso: 2,
          celula: (x: CuidadoDoPlano) => (
            <View>
              <Texto peso="forte" linhas={1}>
                {x.titulo}
              </Texto>
              <Texto suave pequeno linhas={2}>
                {x.categoria === 'medicamento' ? detalheDoCuidado(x) : NOMES_CATEGORIAS[x.categoria]}
              </Texto>
            </View>
          ),
        },
        { titulo: 'Quando', peso: 2, celula: (x: CuidadoDoPlano) => <Texto linhas={2}>{quandoDoCuidado(x)}</Texto> },
        {
          titulo: 'Situação',
          peso: 1,
          prioridade: 2,
          celula: (x: CuidadoDoPlano) => (ativos(x) ? <Texto suave>{x.categoria === 'medicamento' ? 'em uso' : 'ativo'}</Texto> : <Etiqueta texto="Suspenso" tom="perigo" icone={null} />),
        },
      ]}
      linhas={[...lista].sort((a, b) => Number(b.ativo) - Number(a.ativo))}
      chave={(x) => x.registroId}
      aoEscolher={podeEditar ? abrir : undefined}
    />
  );

  return (
    <>
      <DuasColunas
        principal={
          <>
            <Cartao
              titulo="Medicamentos"
              semRespiro
              gap={0}
              acao={podeEditar ? <Botao titulo="Novo medicamento" icone="mais" variante="secundario" pequeno onPress={() => setEdicao({ tipo: 'cuidado', categoria: 'medicamento' })} /> : null}>
              {medicamentos.length ? tabela(medicamentos, 'Medicamento') : <EstadoVazio icone="remedio" titulo="Nenhum medicamento cadastrado" />}
            </Cartao>
            <Cartao
              titulo="Outros cuidados"
              semRespiro
              gap={0}
              acao={podeEditar ? <Botao titulo="Novo cuidado" icone="mais" variante="secundario" pequeno onPress={() => setEdicao({ tipo: 'cuidado', categoria: 'medicao' })} /> : null}>
              {outros.length ? tabela(outros, 'Cuidado') : <EstadoVazio icone="paciente" titulo="Nenhum outro cuidado cadastrado" />}
            </Cartao>
          </>
        }
        lateral={
          <>
            <Cartao
              titulo="Turnos"
              gap={esp[3]}
              acao={podeEditar ? <Botao titulo="Novo turno" icone="mais" variante="discreto" pequeno onPress={() => setEdicao({ tipo: 'turno' })} /> : null}>
              {plano.turnos.length === 0 ? <Texto suave>Nenhum turno cadastrado.</Texto> : null}
              {plano.turnos.map((t) => (
                <View key={t.registroId} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
                  <Icone nome="relogio" cor={c.textoSuave} />
                  <View style={{ flex: 1 }}>
                    <Texto peso="forte">
                      {diasDoTurno(t.diasSemana)} · {horarioDoTurno(t)}
                    </Texto>
                    <Texto suave pequeno>
                      {t.qtdCuidadores === 1 ? '1 cuidador' : `${t.qtdCuidadores} cuidadores`}
                      {t.ativo ? '' : ' · desligado'}
                    </Texto>
                  </View>
                  {podeEditar ? <Botao titulo="Editar" variante="discreto" pequeno onPress={() => setEdicao({ tipo: 'turno', turno: t })} /> : null}
                </View>
              ))}
            </Cartao>
            <Cartao titulo="Quem muda o plano">
              <Texto suave>
                Os profissionais da equipe do paciente, aqui ou no app (é o mesmo plano). O técnico e os cuidadores veem. Cada mudança fica nos Registros (filtro
                &quot;Plano&quot;), com quem fez e quando.
              </Texto>
              {!podeEditar && p.meuPapel !== 'responsavel' ? <Faixa tom="info" texto="Você vê o plano. Para mudar, é preciso ser profissional da equipe deste paciente." /> : null}
            </Cartao>
          </>
        }
      />
      {edicao?.tipo === 'cuidado' ? (
        <EditorDeCuidado
          paciente={p}
          edicao={edicao}
          aoFechar={() => setEdicao(null)}
          aoSalvar={async () => {
            setEdicao(null);
            await carregar();
          }}
        />
      ) : null}
      {edicao?.tipo === 'turno' ? (
        <EditorDeTurno
          paciente={p}
          turno={edicao.turno ?? null}
          aoFechar={() => setEdicao(null)}
          aoSalvar={async () => {
            setEdicao(null);
            await carregar();
          }}
        />
      ) : null}
    </>
  );
}
