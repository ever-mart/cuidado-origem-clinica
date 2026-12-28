/**
 * paginacao.tsx — LetrasDaLista (Todas, A a Z) e Paginacao (Anterior, números,
 * Próxima) para listas que vêm do banco aos poucos (tela Pacientes, 28/12/2026).
 * No celular as letras rolam para o lado e os números das páginas somem.
 */
import { Pressable, ScrollView, Text, View, useWindowDimensions, type PressableStateCallbackType } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { Texto } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp, fonte, quebra, raio } from '@/tema/tokens';

type Estado = PressableStateCallbackType & { hovered?: boolean };

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function Letra({ texto, rotulo, ativa, vazia, celular, onPress }: { texto: string; rotulo: string; ativa: boolean; vazia: boolean; celular: boolean; onPress: () => void }) {
  const c = useCores();
  return (
    <Pressable
      role="radio"
      aria-checked={ativa}
      accessibilityLabel={rotulo}
      disabled={vazia}
      onPress={onPress}
      style={(s: Estado) => ({
        height: celular ? 44 : 32,
        minWidth: celular ? 44 : 31,
        paddingHorizontal: texto.length > 1 ? esp[3] : 0,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: raio.m,
        borderWidth: 1,
        borderColor: s.hovered && !vazia ? c.destaque : 'transparent',
        backgroundColor: ativa ? c.destaque : vazia ? 'transparent' : c.superficie2,
      })}>
      <Text style={{ color: ativa ? c.destaqueTexto : vazia ? c.textoSuave : c.texto, opacity: vazia ? 0.55 : 1, fontFamily: fonte.textoForte, fontSize: 14 }}>{texto}</Text>
    </Pressable>
  );
}

/** `contagem`: quantos há em cada letra; letra sem ninguém fica apagada. `valor` null = todas. */
export function LetrasDaLista({ contagem, valor, aoEscolher, nomeDoItem }: { contagem: Record<string, number>; valor: string | null; aoEscolher: (l: string | null) => void; nomeDoItem: [singular: string, plural: string] }) {
  const { width } = useWindowDimensions();
  const celular = width < quebra.celular;
  const botoes = (
    <>
      <Letra texto="Todas" rotulo="Todas as letras" ativa={valor === null} vazia={false} celular={celular} onPress={() => aoEscolher(null)} />
      {LETRAS.map((l) => {
        const n = contagem[l] ?? 0;
        return (
          <Letra
            key={l}
            texto={l}
            rotulo={`${l}: ${n === 0 ? 'nenhum' : n} ${n > 1 ? nomeDoItem[1] : nomeDoItem[0]}`}
            ativa={valor === l}
            vazia={n === 0 && valor !== l}
            celular={celular}
            onPress={() => aoEscolher(l)}
          />
        );
      })}
    </>
  );
  if (celular) {
    return (
      <ScrollView horizontal role="radiogroup" aria-label="Primeira letra do nome" contentContainerStyle={{ gap: esp[1] + 2, paddingHorizontal: esp[5] }}>
        {botoes}
      </ScrollView>
    );
  }
  return (
    <View role="radiogroup" aria-label="Primeira letra do nome" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, paddingHorizontal: esp[5] }}>
      {botoes}
    </View>
  );
}

/** Botão da paginação: o número de uma página, ou Anterior/Próxima (com a seta do lado certo). */
function BotaoDaPagina(props: { titulo: string; rotulo: string; antes?: NomeDoIcone; depois?: NomeDoIcone; atual?: boolean; desabilitado?: boolean; onPress: () => void }) {
  const c = useCores();
  const celular = useWindowDimensions().width < quebra.celular;
  const cor = props.atual ? c.destaqueTexto : c.texto;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.rotulo}
      aria-current={props.atual ? 'page' : undefined}
      disabled={props.desabilitado}
      onPress={props.onPress}
      style={(s: Estado) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: esp[1],
        minWidth: 32,
        height: celular ? 44 : 32,
        paddingHorizontal: props.antes || props.depois ? esp[3] : esp[1],
        borderRadius: raio.m,
        borderWidth: 1,
        borderColor: props.atual ? c.destaque : c.borda,
        backgroundColor: props.atual ? c.destaque : s.hovered && !props.desabilitado ? c.superficie2 : c.superficie,
        opacity: props.desabilitado ? 0.5 : 1,
      })}>
      {props.antes ? <Icone nome={props.antes} cor={cor} tamanho={15} /> : null}
      <Text style={{ color: cor, fontFamily: fonte.textoForte, fontSize: 13 }}>{props.titulo}</Text>
      {props.depois ? <Icone nome={props.depois} cor={cor} tamanho={15} /> : null}
    </Pressable>
  );
}

/** As páginas mostradas: a primeira, a última e as vizinhas da atual; null = reticências. */
function paginasVisiveis(atual: number, ultima: number): (number | null)[] {
  if (ultima <= 7) return Array.from({ length: ultima }, (_, i) => i + 1);
  const meio = [atual - 1, atual, atual + 1].filter((n) => n > 1 && n < ultima);
  return [1, ...(meio[0] > 2 ? [null] : []), ...meio, ...(meio[meio.length - 1] < ultima - 1 ? [null] : []), ultima];
}

export function Paginacao({ total, pagina, porPagina, aoIr, nomeDoItem }: { total: number; pagina: number; porPagina: number; aoIr: (pagina: number) => void; nomeDoItem: [singular: string, plural: string] }) {
  const { width } = useWindowDimensions();
  const ultima = Math.max(1, Math.ceil(total / porPagina));
  const de = (pagina - 1) * porPagina + 1;
  const nome = total === 1 ? nomeDoItem[0] : nomeDoItem[1];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: esp[3], paddingVertical: esp[3], paddingHorizontal: esp[5] }}>
      <View aria-live="polite">
        <Texto suave>{ultima === 1 ? `${total} ${nome}` : `${de} a ${Math.min(de + porPagina - 1, total)} de ${total} ${nome}`}</Texto>
      </View>
      {ultima > 1 ? (
        <View role="navigation" aria-label="Páginas" style={{ flexDirection: 'row', alignItems: 'center', gap: esp[1] + 2 }}>
          <BotaoDaPagina titulo="Anterior" rotulo="Página anterior" antes="anterior" desabilitado={pagina <= 1} onPress={() => aoIr(pagina - 1)} />
          {width >= quebra.celular
            ? paginasVisiveis(pagina, ultima).map((n, i) =>
                n === null ? (
                  <Texto key={`r${i}`} suave>
                    …
                  </Texto>
                ) : (
                  <BotaoDaPagina key={n} titulo={String(n)} rotulo={`Página ${n}`} atual={n === pagina} onPress={() => aoIr(n)} />
                )
              )
            : null}
          <BotaoDaPagina titulo="Próxima" rotulo="Próxima página" depois="seta" desabilitado={pagina >= ultima} onPress={() => aoIr(pagina + 1)} />
        </View>
      ) : null}
    </View>
  );
}
