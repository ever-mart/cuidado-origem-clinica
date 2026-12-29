/**
 * calendario.tsx — o mês em grade (domingo a sábado, pedido do Everson em 29/12/2026) da agenda de visitas de
 * supervisão (pedido do Everson em 29/12/2026). Cada dia mostra as visitas:
 * agendadas, feitas e as próximas previstas pela regra de cada paciente
 * (borda tracejada). Clicar numa visita abre a visita; clicar no espaço livre
 * de um dia de hoje em diante abre "Agendar visita" naquela data.
 * Cada visita mostra a hora marcada (a feita, a hora em que foi feita); no
 * dia, vão em ordem de hora (as sem hora por último).
 */
import { Pressable, View, type PressableStateCallbackType } from 'react-native';

import { BotaoIcone, Botao } from '@/componentes/ui/botao';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { somarDias } from '@/servidor/visitas';
import { useCores } from '@/tema/tema';
import { esp, raio, type Tom } from '@/tema/tokens';

type Estado = PressableStateCallbackType & { hovered?: boolean };

export type ItemDoCalendario = {
  chave: string;
  data: string;
  texto: string;
  /** HH:MM. */
  hora?: string | null;
  detalhe?: string;
  tom: Tom;
  prevista?: boolean;
  aoAbrir: () => void;
};

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MAX_POR_DIA = 4;

/** Primeiro e último dia da grade de um mês (AAAA-MM), de domingo a sábado. */
export function gradeDoMes(mes: string): { de: string; ate: string } {
  const primeiro = `${mes}-01`;
  const dow = new Date(`${primeiro}T12:00:00Z`).getUTCDay(); // domingo = 0
  const de = somarDias(primeiro, -dow);
  const [a, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10);
  const dowFim = new Date(`${ultimo}T12:00:00Z`).getUTCDay();
  return { de, ate: somarDias(ultimo, 6 - dowFim) };
}

export function mesVizinho(mes: string, passo: number): string {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + passo, 1, 12));
  return d.toISOString().slice(0, 7);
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
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderRadius: raio.p,
        borderWidth: 1,
        borderStyle: item.prevista ? 'dashed' : 'solid',
        borderColor: s.hovered ? cor : item.prevista ? c.borda : 'transparent',
        backgroundColor: item.prevista ? 'transparent' : c.superficie2,
        paddingHorizontal: 4,
        paddingVertical: 2,
      })}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: cor }} />
      {item.hora ? (
        <Texto pequeno peso="medio" cor={item.prevista ? c.textoSuave : undefined} estilo={{ fontSize: 12, fontVariant: ['tabular-nums'] }}>
          {item.hora}
        </Texto>
      ) : null}
      <Texto pequeno linhas={1} cor={item.prevista ? c.textoSuave : undefined} estilo={{ flex: 1, fontSize: 12 }}>
        {item.texto}
      </Texto>
    </Pressable>
  );
}

export function CalendarioDoMes({
  mes,
  hoje,
  itens,
  aoMudarMes,
  aoEscolherDia,
  aoVerDia,
}: {
  mes: string;
  hoje: string;
  itens: ItemDoCalendario[];
  aoMudarMes: (mes: string) => void;
  /** Dia livre de hoje em diante (agendar). */
  aoEscolherDia?: (data: string) => void;
  /** "+N visitas": ver todas as do dia. */
  aoVerDia: (data: string, itens: ItemDoCalendario[]) => void;
}) {
  const c = useCores();
  const { de, ate } = gradeDoMes(mes);
  const dias: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(d);
  const semanas: string[][] = [];
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7));
  const porDia = new Map<string, ItemDoCalendario[]>();
  for (const it of itens) porDia.set(it.data, [...(porDia.get(it.data) ?? []), it]);
  for (const lista of porDia.values()) lista.sort((x, y) => (x.hora ?? '99:99').localeCompare(y.hora ?? '99:99'));
  const [a, m] = mes.split('-').map(Number);

  return (
    <View style={{ backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingHorizontal: esp[4], paddingVertical: esp[3], borderBottomWidth: 1, borderBottomColor: c.borda }}>
        <BotaoIcone icone="anterior" rotulo="Mês anterior" onPress={() => aoMudarMes(mesVizinho(mes, -1))} />
        <Titulo nivel={2} estilo={{ flex: 1, textAlign: 'center' }}>
          {`${MESES[m - 1]} de ${a}`}
        </Titulo>
        <BotaoIcone icone="seta" rotulo="Próximo mês" onPress={() => aoMudarMes(mesVizinho(mes, 1))} />
        {mes !== hoje.slice(0, 7) ? <Botao titulo="Hoje" variante="secundario" pequeno onPress={() => aoMudarMes(hoje.slice(0, 7))} /> : null}
      </View>
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.borda }}>
        {DIAS.map((d) => (
          <View key={d} style={{ flex: 1, paddingVertical: esp[1] + 2, alignItems: 'center' }}>
            <Texto suave pequeno peso="medio">
              {d}
            </Texto>
          </View>
        ))}
      </View>
      {semanas.map((sem, i) => (
        <View key={sem[0]} style={{ flexDirection: 'row', borderTopWidth: i ? 1 : 0, borderTopColor: c.borda }}>
          {sem.map((d, k) => {
            const lista = porDia.get(d) ?? [];
            const doMes = d.slice(0, 7) === mes;
            const ehHoje = d === hoje;
            const livre = !!aoEscolherDia && d >= hoje;
            return (
              <Pressable
                key={d}
                accessibilityRole={livre ? 'button' : undefined}
                accessibilityLabel={livre ? `Agendar visita em ${d.split('-').reverse().join('/')}` : undefined}
                disabled={!livre}
                onPress={() => livre && aoEscolherDia?.(d)}
                style={(s: Estado) => ({
                  flex: 1,
                  minWidth: 0,
                  minHeight: 104,
                  padding: esp[1] + 2,
                  gap: 3,
                  borderLeftWidth: k ? 1 : 0,
                  borderLeftColor: c.borda,
                  backgroundColor: s.hovered && livre ? c.superficie2 : doMes ? c.superficie : c.fundo,
                })}>
                <View style={{ flexDirection: 'row' }}>
                  <View
                    style={{
                      minWidth: 22,
                      height: 22,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: ehHoje ? c.destaque : 'transparent',
                    }}>
                    <Texto pequeno peso={ehHoje ? 'forte' : 'normal'} cor={ehHoje ? c.destaqueTexto : doMes ? c.texto : c.textoSuave}>
                      {String(Number(d.slice(8, 10)))}
                    </Texto>
                  </View>
                </View>
                {lista.slice(0, MAX_POR_DIA).map((it) => (
                  <Item key={it.chave} item={it} />
                ))}
                {lista.length > MAX_POR_DIA ? (
                  <Pressable accessibilityRole="button" onPress={() => aoVerDia(d, lista)} hitSlop={4}>
                    <Texto pequeno cor={c.destaque} estilo={{ fontSize: 11 }}>
                      {`+${lista.length - MAX_POR_DIA} visitas`}
                    </Texto>
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
