/**
 * semana.tsx — a semana em horas (domingo a sábado) da agenda de visitas de
 * supervisão. É a vista que abre por padrão, na semana atual (pedido do
 * Everson em 29/12/2026).
 *
 * As visitas não têm duração: cada uma fica na linha da hora em que foi
 * marcada (a feita, na hora em que foi feita), com a hora certa escrita
 * antes do nome. As horas mostradas vão das 7h às 19h e crescem se alguma
 * visita da semana estiver fora disso. As visitas sem hora (marcadas antes de
 * a hora existir) ficam numa linha "Sem hora", no topo. Clicar num espaço livre
 * de agora em diante abre "Agendar visita" naquele dia e hora.
 */
import { Pressable, View, type PressableStateCallbackType } from 'react-native';

import { BotaoIcone, Botao } from '@/componentes/ui/botao';
import { Texto, Titulo } from '@/componentes/ui/texto';
import type { ItemDoCalendario } from '@/componentes/visitas/calendario';
import { somarDias } from '@/servidor/visitas';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

type Estado = PressableStateCallbackType & { hovered?: boolean };

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const PRIMEIRA = 7;
const ULTIMA = 19;
const LARGURA_DAS_HORAS = 56;

/** Domingo da semana de uma data (a semana vai de domingo a sábado). */
export function domingoDe(iso: string): string {
  return somarDias(iso, -new Date(`${iso}T12:00:00Z`).getUTCDay());
}

const diaCurto = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`;

function nomeDaSemana(domingo: string): string {
  const sabado = somarDias(domingo, 6);
  return domingo.slice(0, 4) === sabado.slice(0, 4)
    ? `${diaCurto(domingo)} a ${diaCurto(sabado)} de ${sabado.slice(0, 4)}`
    : `${diaCurto(domingo)} de ${domingo.slice(0, 4)} a ${diaCurto(sabado)} de ${sabado.slice(0, 4)}`;
}

function Item({ item }: { item: ItemDoCalendario }) {
  const c = useCores();
  const cor = item.tom === 'perigo' ? c.perigo : item.tom === 'atencao' ? c.atencao : item.tom === 'sucesso' ? c.sucesso : item.tom === 'info' ? c.destaque : c.textoSuave;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.hora, item.texto, item.detalhe].filter(Boolean).join('. ')}
      onPress={item.aoAbrir}
      style={(s: Estado) => ({
        borderRadius: raio.p,
        borderWidth: 1,
        borderStyle: item.prevista ? 'dashed' : 'solid',
        borderColor: s.hovered ? cor : item.prevista ? c.borda : 'transparent',
        borderLeftWidth: 3,
        borderLeftColor: cor,
        backgroundColor: item.prevista ? 'transparent' : c.superficie2,
        paddingHorizontal: 5,
        paddingVertical: 3,
      })}>
      <Texto pequeno peso="medio" linhas={1} cor={item.prevista ? c.textoSuave : undefined} estilo={{ fontSize: 12 }}>
        {item.hora ? `${item.hora} ${item.texto}` : item.texto}
      </Texto>
      {item.detalhe ? (
        <Texto suave pequeno linhas={1} estilo={{ fontSize: 11 }}>
          {item.detalhe}
        </Texto>
      ) : null}
    </Pressable>
  );
}

export function SemanaEmHoras({
  domingo,
  hoje,
  agora,
  itens,
  aoMudarSemana,
  aoEscolherHora,
}: {
  /** Domingo da semana mostrada (AAAA-MM-DD). */
  domingo: string;
  hoje: string;
  /** Hora de agora em Brasília (HH:MM), para não oferecer agendar no passado. */
  agora: string;
  itens: ItemDoCalendario[];
  aoMudarSemana: (domingo: string) => void;
  /** Espaço livre de agora em diante (agendar naquele dia e hora). */
  aoEscolherHora?: (data: string, hora: string) => void;
}) {
  const c = useCores();
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(domingo, i));
  const daSemana = itens.filter((it) => it.data >= dias[0] && it.data <= dias[6]);
  const horaDe = (it: ItemDoCalendario) => (it.hora ? Number(it.hora.slice(0, 2)) : null);
  const horasDosItens = daSemana.map(horaDe).filter((h): h is number => h !== null);
  const primeira = Math.min(PRIMEIRA, ...horasDosItens);
  const ultima = Math.max(ULTIMA, ...horasDosItens);
  const horas = Array.from({ length: ultima - primeira + 1 }, (_, i) => primeira + i);
  const semHora = daSemana.filter((it) => !it.hora);
  const naCelula = (dia: string, h: number | null) =>
    daSemana.filter((it) => it.data === dia && horaDe(it) === h).sort((x, y) => (x.hora ?? '').localeCompare(y.hora ?? ''));
  const semanaDeHoje = domingoDe(hoje);
  const horaDeAgora = Number(agora.slice(0, 2));

  const linha = (h: number | null, rotulo: string) => (
    <View key={rotulo} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.borda }}>
      <View style={{ width: LARGURA_DAS_HORAS, paddingTop: 4, paddingRight: esp[1] + 2, alignItems: 'flex-end' }}>
        <Texto suave pequeno estilo={{ fontSize: 11, fontVariant: ['tabular-nums'] }}>
          {rotulo}
        </Texto>
      </View>
      {dias.map((d) => {
        const lista = naCelula(d, h);
        const livre = h !== null && !!aoEscolherHora && (d > hoje || (d === hoje && h >= horaDeAgora));
        return (
          <Pressable
            key={d}
            accessibilityRole={livre ? 'button' : undefined}
            accessibilityLabel={livre ? `Agendar visita em ${d.split('-').reverse().join('/')} às ${String(h).padStart(2, '0')}:00` : undefined}
            disabled={!livre}
            onPress={() => livre && aoEscolherHora?.(d, `${String(h).padStart(2, '0')}:00`)}
            style={(s: Estado) => ({
              flex: 1,
              minWidth: 0,
              minHeight: h === null ? 32 : 44,
              padding: 3,
              gap: 3,
              borderLeftWidth: 1,
              borderLeftColor: c.borda,
              backgroundColor: s.hovered && livre ? c.superficie2 : d === hoje ? c.fundo : c.superficie,
            })}>
            {lista.map((it) => (
              <Item key={it.chave} item={it} />
            ))}
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={{ backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingHorizontal: esp[4], paddingVertical: esp[3], borderBottomWidth: 1, borderBottomColor: c.borda }}>
        <BotaoIcone icone="anterior" rotulo="Semana anterior" onPress={() => aoMudarSemana(somarDias(domingo, -7))} />
        <Titulo nivel={2} estilo={{ flex: 1, textAlign: 'center' }}>
          {nomeDaSemana(domingo)}
        </Titulo>
        <BotaoIcone icone="seta" rotulo="Próxima semana" onPress={() => aoMudarSemana(somarDias(domingo, 7))} />
        {domingo !== semanaDeHoje ? <Botao titulo="Hoje" variante="secundario" pequeno onPress={() => aoMudarSemana(semanaDeHoje)} /> : null}
      </View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: LARGURA_DAS_HORAS }} />
        {dias.map((d, i) => {
          const ehHoje = d === hoje;
          return (
            <View key={d} style={{ flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: esp[1] + 2, borderLeftWidth: 1, borderLeftColor: c.borda }}>
              <Texto suave pequeno peso="medio">
                {DIAS[i]}
              </Texto>
              <View
                style={{
                  minWidth: 24,
                  height: 24,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: ehHoje ? c.destaque : 'transparent',
                }}>
                <Texto peso={ehHoje ? 'forte' : 'medio'} cor={ehHoje ? c.destaqueTexto : c.texto}>
                  {String(Number(d.slice(8, 10)))}
                </Texto>
              </View>
            </View>
          );
        })}
      </View>
      {semHora.length ? linha(null, 'Sem hora') : null}
      {horas.map((h) => linha(h, `${String(h).padStart(2, '0')}:00`))}
    </View>
  );
}
