/**
 * painel-do-profissional.tsx — Início do Profissional Responsável (sugestão
 * aprovada em 09/12/2026): 12 indicadores de todos os pacientes em que ele é
 * profissional da equipe, para Hoje, 7 dias ou 30 dias. As contas estão em
 * src/servidor/indicadores-profissional.ts (mesmas regras do app).
 *
 *  1 Doses no horário · 2 Doses não dadas · 3 Medições fora da referência ·
 *  4 Ocorrências · 5 Estoque no mínimo · 6 Consultas próximas ·
 *  7 Plantões cobertos · 8 Pendências abertas · 9 Pacientes que precisam de
 *  atenção · 10 Doses no horário por dia · 11 Próximas horas ·
 *  12 Desde o seu último acesso.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { DuasColunas } from '@/componentes/ui/pagina';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { NOMES_CATEGORIAS } from '@/regras/cuidados/tipos';
import { useAoVivo } from '@/servidor/ao-vivo';
import { chaveDoNavegador } from '@/servidor/ambiente';
import {
  calcularIndicadores,
  carregarPacientesDoProfissional,
  TOLERANCIA_MINUTOS,
  type DadosDoPaciente,
  type Indicadores,
  type Periodo,
} from '@/servidor/indicadores-profissional';
import type { Paciente } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp, fonte, quebra, tamanho, type Tom } from '@/tema/tokens';

const PERIODOS: { rotulo: string; valor: Periodo }[] = [
  { rotulo: 'Hoje', valor: 'hoje' },
  { rotulo: '7 dias', valor: '7' },
  { rotulo: '30 dias', valor: '30' },
];

const p2 = (n: number) => String(n).padStart(2, '0');
const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const hora = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function quando(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return `hoje, ${hora(d)}`;
  if (d.toDateString() === ontem.toDateString()) return `ontem, ${hora(d)}`;
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}, ${hora(d)}`;
}

function diaEHora(d: Date): string {
  const hoje = new Date();
  const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
  const dia = d.toDateString() === hoje.toDateString() ? 'hoje' : d.toDateString() === amanha.toDateString() ? 'amanhã' : `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
  return `${dia} às ${hora(d)}`;
}

// ---------------------------------------------------------------- último acesso

const CHAVE_ACESSO = chaveDoNavegador('cuidado-origem-clinica:ultimo-acesso-inicio');

/**
 * O "último acesso" vale para toda a visita: na primeira abertura do Início
 * nesta aba, guarda o anterior e grava o de agora. Sem registro: 24 horas atrás.
 */
function ultimoAcesso(eu: string): Date {
  const padrao = new Date(Date.now() - 24 * 3600_000);
  try {
    const sessao = globalThis.sessionStorage?.getItem(`${CHAVE_ACESSO}:${eu}`);
    if (sessao) return new Date(sessao);
    const anterior = globalThis.localStorage?.getItem(`${CHAVE_ACESSO}:${eu}`);
    const valor = anterior ? new Date(anterior) : padrao;
    globalThis.sessionStorage?.setItem(`${CHAVE_ACESSO}:${eu}`, valor.toISOString());
    globalThis.localStorage?.setItem(`${CHAVE_ACESSO}:${eu}`, new Date().toISOString());
    return Number.isNaN(valor.getTime()) ? padrao : valor;
  } catch {
    return padrao;
  }
}

// ---------------------------------------------------------------- peças

function Numero({ n }: { n: number }) {
  const c = useCores();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top: esp[3], right: esp[3], width: 20, height: 20, borderRadius: 10, backgroundColor: c.superficie2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonte.textoForte, fontSize: 11, color: c.textoSuave }}>{n}</Text>
    </View>
  );
}

function Bloco(props: { n: number; icone: NomeDoIcone; rotulo: string; valor: string; de?: string; detalhe?: string; etiqueta?: { texto: string; tom: Tom } | null }) {
  const c = useCores();
  const { width } = useWindowDimensions();
  const base = width < quebra.celular ? '100%' : width < quebra.tablet ? '47%' : '22%';
  return (
    <View style={{ flexGrow: 1, flexBasis: base, minWidth: 200 }}>
      <Cartao gap={esp[1]}>
        <Numero n={props.n} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingRight: esp[5] }}>
          <Icone nome={props.icone} cor={c.textoSuave} tamanho={16} />
          <Texto suave pequeno peso="forte">
            {props.rotulo}
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: esp[1], flexWrap: 'wrap' }}>
          <Text style={{ fontFamily: fonte.titulo, fontSize: tamanho.indicador, color: c.texto }}>{props.valor}</Text>
          {props.de ? <Texto suave>{props.de}</Texto> : null}
        </View>
        {props.detalhe ? (
          <Texto suave pequeno>
            {props.detalhe}
          </Texto>
        ) : null}
        {props.etiqueta ? (
          <View style={{ flexDirection: 'row', marginTop: esp[1] }}>
            <Etiqueta texto={props.etiqueta.texto} tom={props.etiqueta.tom} />
          </View>
        ) : null}
      </Cartao>
    </View>
  );
}

function CartaoNumerado({ n, titulo, subtitulo, children }: { n: number; titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <Cartao gap={esp[3]}>
      <Numero n={n} />
      <View style={{ gap: 2, paddingRight: esp[5] }}>
        <Titulo nivel={2}>{titulo}</Titulo>
        {subtitulo ? (
          <Texto suave pequeno>
            {subtitulo}
          </Texto>
        ) : null}
      </View>
      {children}
    </Cartao>
  );
}

function irParaPaciente(contrato: string, aba?: string) {
  router.push({ pathname: '/pacientes/[contrato]', params: aba ? { contrato, aba } : { contrato } });
}

/** 10. Barras por dia (uma série, um eixo; o valor do dia aparece ao passar o mouse ou tocar). */
function GraficoPorDia({ dados }: { dados: Indicadores['adesaoPorDia'] }) {
  const c = useCores();
  const [marcado, setMarcado] = useState<number | null>(null);
  const validos = dados.map((d) => d.pct).filter((x): x is number => x !== null);
  const piso = validos.length ? Math.max(0, Math.min(80, Math.floor((Math.min(...validos) - 5) / 10) * 10)) : 0;
  const ALTURA = 150;
  const y = (pct: number) => ((pct - piso) / (100 - piso)) * ALTURA;
  const meta = 95;
  const i = marcado ?? dados.length - 1;
  const d = dados[i];
  const muitos = dados.length > 10;
  return (
    <View style={{ gap: esp[2] }}>
      <Text style={{ fontFamily: fonte.textoMedio, fontSize: 13, color: c.texto }}>
        {d ? `${d.dia === dados[dados.length - 1].dia && marcado === null ? 'Hoje' : `${SEMANA[new Date(`${d.dia}T12:00`).getDay()]}, ${diaMes(d.dia)}`}: ${d.pct === null ? 'sem doses previstas' : `${d.pct}% (${d.noHorario} de ${d.previstas})`}` : ''}
      </Text>
      <View style={{ flexDirection: 'row', gap: esp[2] }}>
        <View style={{ height: ALTURA, justifyContent: 'space-between', alignItems: 'flex-end', width: 34 }}>
          <Texto suave pequeno>
            100%
          </Texto>
          <Texto suave pequeno>{`${piso}%`}</Texto>
        </View>
        <View style={{ flex: 1, height: ALTURA, flexDirection: 'row', alignItems: 'flex-end', gap: muitos ? 2 : esp[2], borderBottomWidth: 1, borderBottomColor: c.borda }}>
          <View
            style={{ position: 'absolute', left: 0, right: 0, bottom: y(meta), borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.textoSuave, opacity: 0.6 }}
            accessibilityElementsHidden
          />
          {dados.map((x, k) => (
            <Pressable
              key={x.dia}
              accessibilityRole="button"
              accessibilityLabel={`${diaMes(x.dia)}: ${x.pct === null ? 'sem doses previstas' : `${x.pct}%, ${x.noHorario} de ${x.previstas}`}`}
              onHoverIn={() => setMarcado(k)}
              onHoverOut={() => setMarcado(null)}
              onPress={() => setMarcado(k)}
              style={{ flex: 1, height: ALTURA, justifyContent: 'flex-end' }}>
              <View
                style={{
                  height: x.pct === null ? 2 : Math.max(2, y(x.pct)),
                  backgroundColor: x.pct === null ? c.borda : c.destaque,
                  opacity: x.pct === null || k === i ? 1 : 0.7,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: muitos ? 2 : esp[2], marginLeft: 34 + esp[2] }}>
        {dados.map((x, k) => (
          <Text key={x.dia} style={{ flex: 1, textAlign: 'center', fontFamily: k === dados.length - 1 ? fonte.textoForte : fonte.texto, fontSize: 11, color: c.textoSuave }}>
            {muitos ? (k % 5 === 4 || k === dados.length - 1 ? diaMes(x.dia) : '') : k === dados.length - 1 ? 'hoje' : SEMANA[new Date(`${x.dia}T12:00`).getDay()]}
          </Text>
        ))}
      </View>
      <Texto suave pequeno>{`Linha tracejada: meta de ${meta}%. O eixo começa em ${piso}% para mostrar a variação. Passe o mouse (ou toque) numa barra para ver o dia.`}</Texto>
    </View>
  );
}

// ---------------------------------------------------------------- tela

export function PainelDoProfissional({ pacientes, eu }: { pacientes: Paciente[]; eu: string }) {
  const c = useCores();
  const [periodo, setPeriodo] = useState<Periodo>('7');
  const [dados, setDados] = useState<DadosDoPaciente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [acesso] = useState(() => ultimoAcesso(eu));
  const meus = useMemo(
    // A lista de pacientes não traz o papel; quem é profissional na clínica entra na equipe como
    // Responsável (Corresponsável), então basta estar na equipe (este painel só aparece para profissionais).
    () => pacientes.filter((p) => p.minhaEquipe && p.meuPapel !== 'cuidador' && (p.estado === 'ativo' || p.estado === 'em_aviso')),
    [pacientes]
  );
  const chave = meus.map((p) => p.contrato).join(',');

  // Cada busca ganha um número; só a mais recente vale (a tela pode ter mudado no meio).
  const busca = useRef(0);
  const carregar = useCallback(() => {
    const n = ++busca.current;
    carregarPacientesDoProfissional(meus, eu).then(
      (d) => n === busca.current && (setDados(d), setErro(null)),
      (e: unknown) => n === busca.current && setErro(e instanceof Error ? e.message : String(e))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, eu]);

  useFocusEffect(
    useCallback(() => {
      carregar();
      return () => {
        busca.current++;
      };
    }, [carregar])
  );
  // Ao vivo: registro novo de qualquer um dos meus pacientes atualiza os indicadores.
  useAoVivo(
    meus.map((p) => p.contrato),
    carregar
  );

  const ind = useMemo(() => (dados ? calcularIndicadores(dados, periodo, new Date(), eu, acesso) : null), [dados, periodo, eu, acesso]);

  if (meus.length === 0) {
    return (
      <Cartao>
        <EstadoVazio
          icone="paciente"
          titulo="Seus pacientes"
          texto="Quando o responsável técnico puser você na equipe de um paciente como profissional, os números de todos eles aparecem aqui."
        />
      </Cartao>
    );
  }
  if (!ind) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={8} />}</Cartao>;

  const periodoTexto = periodo === 'hoje' ? 'hoje' : `últimos ${ind.dias.length} dias (${diaMes(ind.dias[0])} a ${diaMes(ind.dias[ind.dias.length - 1])})`;
  const dif = ind.adesao.pct !== null && ind.adesao.anterior !== null ? ind.adesao.pct - ind.adesao.anterior : null;
  const nomePeriodoAnterior = periodo === 'hoje' ? 'ontem' : 'período anterior';

  return (
    <View style={{ gap: esp[4] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: esp[3], flexWrap: 'wrap' }}>
        <Texto suave>
          Você acompanha <Text style={{ fontFamily: fonte.textoForte, color: c.texto }}>{plural(ind.pacientes, 'paciente', 'pacientes')}</Text> como profissional · {periodoTexto}
        </Texto>
        <Filtros opcoes={PERIODOS} valor={periodo} aoEscolher={setPeriodo} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
        <Bloco
          n={1}
          icone="remedio"
          rotulo="Doses no horário"
          valor={ind.adesao.pct === null ? '—' : `${ind.adesao.pct}%`}
          de={ind.adesao.previstas ? `${ind.adesao.noHorario} de ${ind.adesao.previstas}` : 'nenhuma dose prevista'}
          detalhe={`Dadas até ${TOLERANCIA_MINUTOS} min do horário previsto`}
          etiqueta={
            dif === null
              ? null
              : { texto: dif === 0 ? `igual ao ${nomePeriodoAnterior}` : `${dif > 0 ? '▲' : '▼'} ${plural(Math.abs(dif), 'ponto', 'pontos')} vs. ${nomePeriodoAnterior}`, tom: dif >= 0 ? 'sucesso' : 'atencao' }
          }
        />
        <Bloco
          n={2}
          icone="alerta"
          rotulo="Doses não dadas"
          valor={String(ind.naoDadas.total)}
          detalhe={ind.naoDadas.total ? [ind.naoDadas.recusas && plural(ind.naoDadas.recusas, 'recusa', 'recusas'), ind.naoDadas.falta && `${ind.naoDadas.falta} por falta do remédio`, ind.naoDadas.outros && `${ind.naoDadas.outros} por outro motivo`].filter(Boolean).join(' · ') : 'Nenhuma dose deixou de ser dada'}
          etiqueta={ind.naoDadas.maisDe && ind.naoDadas.total > 1 ? { texto: `${ind.naoDadas.maisDe.n} com ${ind.naoDadas.maisDe.nome}`, tom: 'atencao' } : null}
        />
        <Bloco
          n={3}
          icone="paciente"
          rotulo="Medições fora da referência"
          valor={String(ind.medicoes.fora)}
          de={`de ${ind.medicoes.total}`}
          detalhe={ind.medicoes.fora ? ind.medicoes.porTipo.map((x) => `${x.nome} ${x.n}`).join(' · ') : 'Todas dentro da referência'}
          etiqueta={ind.medicoes.fora ? { texto: plural(ind.medicoes.pacientes, 'paciente', 'pacientes'), tom: 'perigo' } : null}
        />
        <Bloco
          n={4}
          icone="alerta"
          rotulo="Ocorrências"
          valor={String(ind.ocorrencias.total)}
          detalhe={ind.ocorrencias.total ? ind.ocorrencias.porTitulo.slice(0, 3).map((x) => `${x.n} ${x.nome.toLowerCase()}`).join(' · ') : 'Nenhuma no período'}
          etiqueta={ind.ocorrencias.semAtendimento ? { texto: `${ind.ocorrencias.semAtendimento} sem atendimento`, tom: 'perigo' } : null}
        />
        <Bloco
          n={5}
          icone="caixa"
          rotulo="Estoque no mínimo"
          valor={String(ind.estoque.total)}
          de={ind.estoque.total === 1 ? 'medicamento' : 'medicamentos'}
          detalhe={
            ind.estoque.primeiro
              ? `${ind.estoque.primeiro.titulo} (${ind.estoque.primeiro.paciente})${ind.estoque.primeiro.dias === null ? '' : ind.estoque.primeiro.dias <= 0 ? ' acaba hoje' : ` acaba em ~${plural(ind.estoque.primeiro.dias, 'dia', 'dias')}`}`
              : 'Nenhum medicamento no mínimo'
          }
          etiqueta={ind.estoque.total ? { texto: 'repor', tom: 'atencao' } : null}
        />
        <Bloco
          n={6}
          icone="medico"
          rotulo="Consultas próximas"
          valor={String(ind.consultas.length)}
          de="em 7 dias"
          detalhe={ind.consultas[0] ? `${ind.consultas[0].titulo} · ${ind.consultas[0].paciente} · ${diaEHora(ind.consultas[0].instante)}` : 'Nenhuma consulta marcada'}
          etiqueta={ind.consultas[1] ? { texto: `${ind.consultas[1].titulo} · ${ind.consultas[1].paciente} · ${diaEHora(ind.consultas[1].instante)}`, tom: 'neutra' } : null}
        />
        <Bloco
          n={7}
          icone="relogio"
          rotulo="Plantões cobertos"
          valor={ind.plantoes.turnos ? `${Math.round((ind.plantoes.cobertos / ind.plantoes.turnos) * 100)}%` : '—'}
          de={ind.plantoes.turnos ? `${ind.plantoes.cobertos} de ${ind.plantoes.turnos}` : 'nenhum turno no plano'}
          detalhe={
            ind.plantoes.descobertos[0]
              ? `Turnos do plano com cuidador em plantão. Último sem plantão: ${ind.plantoes.descobertos[0].paciente}, ${diaEHora(ind.plantoes.descobertos[0].inicio)}.`
              : 'Turnos do plano com cuidador em plantão'
          }
          etiqueta={ind.plantoes.descobertos.length ? { texto: `${plural(ind.plantoes.descobertos.length, 'turno', 'turnos')} sem plantão`, tom: 'atencao' } : null}
        />
        <Bloco
          n={8}
          icone="arquivo"
          rotulo="Pendências abertas"
          valor={String(ind.pendencias.abertas)}
          detalhe="Deixadas para o próximo turno"
          etiqueta={ind.pendencias.antigas ? { texto: `${ind.pendencias.antigas} há mais de 24 h`, tom: 'neutra' } : null}
        />
      </View>

      <DuasColunas
        principal={
          <CartaoNumerado n={9} titulo="Pacientes que precisam de atenção" subtitulo="Ordenados pelos alertas. Clique para abrir o paciente.">
            <View>
              {ind.linhas.map((l, k) => (
                <Pressable
                  key={l.contrato}
                  accessibilityRole="button"
                  onPress={() => irParaPaciente(l.contrato)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingVertical: esp[3], borderTopWidth: k === 0 ? 0 : 1, borderTopColor: c.borda, flexWrap: 'wrap' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], width: 170 }}>
                    <Avatar nome={l.nome} chave={l.contrato} tamanho={30} />
                    <Texto peso="forte" linhas={1}>
                      {l.nome}
                    </Texto>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], width: 120 }} accessibilityLabel={`Doses no horário: ${l.adesao ?? '—'}%`}>
                    <View style={{ width: 60, height: 6, borderRadius: 3, backgroundColor: c.superficie2, overflow: 'hidden' }}>
                      <View style={{ width: `${l.adesao ?? 0}%`, height: 6, borderRadius: 3, backgroundColor: c.destaque }} />
                    </View>
                    <Texto>{l.adesao === null ? '—' : `${l.adesao}%`}</Texto>
                  </View>
                  <View style={{ flex: 1, minWidth: 180, flexDirection: 'row', flexWrap: 'wrap', gap: esp[1] }}>
                    {l.alertas.length === 0 ? <Etiqueta texto="Sem alertas" tom="sucesso" /> : null}
                    {l.alertas.slice(0, 3).map((a) => (
                      <Etiqueta key={a.texto} texto={a.texto} tom={a.tom} icone={null} />
                    ))}
                    {l.alertas.length > 3 ? <Etiqueta texto={`+${l.alertas.length - 3}`} tom="neutra" icone={null} /> : null}
                  </View>
                  <Texto suave pequeno>
                    {quando(l.ultimoRegistro)}
                  </Texto>
                </Pressable>
              ))}
            </View>
          </CartaoNumerado>
        }
        lateral={
          <CartaoNumerado n={10} titulo="Doses no horário, por dia" subtitulo="Todos os seus pacientes · meta 95%">
            <GraficoPorDia dados={ind.adesaoPorDia} />
          </CartaoNumerado>
        }
      />

      <DuasColunas
        principal={
          <CartaoNumerado n={11} titulo="Próximas horas nos seus pacientes" subtitulo="O que falta hoje na agenda do plano (atrasados primeiro)">
            {ind.agenda.length === 0 ? <Texto suave>Nada mais previsto para hoje.</Texto> : null}
            <View>
              {ind.agenda.slice(0, 8).map((a, k) => (
                <Pressable
                  key={`${a.contrato}-${a.titulo}-${a.instante.getTime()}`}
                  accessibilityRole="button"
                  onPress={() => irParaPaciente(a.contrato, 'registros')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingVertical: esp[2], borderTopWidth: k === 0 ? 0 : 1, borderTopColor: c.borda }}>
                  <Text style={{ width: 46, fontFamily: fonte.textoForte, fontSize: tamanho.texto, color: a.atrasado ? c.perigo : c.texto }}>{hora(a.instante)}</Text>
                  <Text style={{ flex: 1, fontFamily: fonte.texto, fontSize: tamanho.texto, color: a.atrasado ? c.perigo : c.texto }} numberOfLines={1}>
                    {a.atrasado ? 'Atrasado: ' : ''}
                    {a.titulo} · <Text style={{ fontFamily: fonte.textoForte }}>{a.paciente}</Text>
                  </Text>
                  {a.atrasado ? <Etiqueta texto="sem registro" tom="perigo" /> : <Etiqueta texto={NOMES_CATEGORIAS[a.categoria]} tom="neutra" icone={null} />}
                </Pressable>
              ))}
            </View>
            {ind.agenda.length > 8 ? (
              <Texto suave pequeno>
                + {ind.agenda.length - 8} até o fim do dia
              </Texto>
            ) : null}
          </CartaoNumerado>
        }
        lateral={
          <CartaoNumerado
            n={12}
            titulo="Desde o seu último acesso"
            subtitulo={acesso.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}>
            {(
              [
                [ind.desdeUltimoAcesso.registros, 'registros da equipe nos seus pacientes'],
                [ind.desdeUltimoAcesso.mudancasNoPlano, 'mudanças no plano feitas por outros profissionais'],
                [ind.desdeUltimoAcesso.plantoesComObservacao, 'plantões encerrados com observações'],
                [ind.desdeUltimoAcesso.pacientesNovos.length, ind.desdeUltimoAcesso.pacientesNovos.length > 1 ? `pacientes novos na sua equipe (${ind.desdeUltimoAcesso.pacientesNovos.join(', ')})` : ind.desdeUltimoAcesso.pacientesNovos.length === 1 ? `paciente novo na sua equipe (${ind.desdeUltimoAcesso.pacientesNovos[0]})` : 'pacientes novos na sua equipe'],
              ] as const
            ).map(([n, texto], k) => (
              <View key={texto} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingVertical: esp[2], borderTopWidth: k === 0 ? 0 : 1, borderTopColor: c.borda }}>
                <Text style={{ width: 40, fontFamily: fonte.titulo, fontSize: 20, color: c.texto }}>{n}</Text>
                <Texto estilo={{ flex: 1 }}>{texto}</Texto>
              </View>
            ))}
          </CartaoNumerado>
        }
      />
    </View>
  );
}
