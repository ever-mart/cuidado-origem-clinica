/**
 * campo-especialidades.tsx — as especialidades de uma pessoa da equipe
 * (pedidos do Everson em 27/12/2026). Texto livre, com as especialidades já
 * cadastradas (a lista é uma só para todas as clínicas) aparecendo enquanto se
 * digita, para não criar a mesma com outra escrita. As escolhidas ficam acima
 * da caixa, para a lista de sugestões não as empurrar para baixo.
 *
 * Clicar numa sugestão ou teclar Enter adiciona; o X tira. Um texto que não
 * existe na lista só vira especialidade nova por escolha (Enter ou "Cadastrar"):
 * sair do campo no meio da palavra não cadastra nada. Por isso quem usa o campo
 * confere `digitando` antes de salvar (ver `faltaEscolher`).
 */
import { useState } from 'react';
import { Pressable, ScrollView, Text, View, type TextInputKeyPressEvent } from 'react-native';

import { Campo } from '@/componentes/ui/campo';
import { Icone } from '@/componentes/ui/icone';
import { normalizar } from '@/componentes/ui/selecao-digitavel';
import { MAX_ESPECIALIDADES } from '@/servidor/especialidades';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio } from '@/tema/tokens';

export type EscolhaDeEspecialidades = { escolhidas: string[]; digitando: string };
export const NENHUMA_ESPECIALIDADE: EscolhaDeEspecialidades = { escolhidas: [], digitando: '' };

/** Igual ao banco: acento, maiúscula e espaço sobrando não contam. */
export const chaveDaEspecialidade = (t: string) => normalizar(t).replace(/\s+/g, ' ');

const limpar = (t: string) => {
  const s = t.trim().replace(/\s+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Mensagem quando ficou um texto digitado sem escolher; null = pode salvar. */
export const faltaEscolher = (v: EscolhaDeEspecialidades) =>
  v.digitando.trim() ? `Em Especialidades, escolha "${limpar(v.digitando)}" na lista (ou tecle Enter), ou apague o texto.` : null;

export function CampoEspecialidades({
  valor,
  sugestoes,
  aguardando = [],
  aoMudar,
}: {
  valor: EscolhaDeEspecialidades;
  /** As especialidades já cadastradas. */
  sugestoes: string[];
  /** As que a clínica pediu para tirar e o Cuidador ainda não respondeu no app. */
  aguardando?: string[];
  aoMudar: (v: EscolhaDeEspecialidades) => void;
}) {
  const c = useCores();
  const [foco, setFoco] = useState(false);
  const [marcado, setMarcado] = useState(0);
  const { escolhidas, digitando } = valor;
  const chave = chaveDaEspecialidade(digitando);
  const jaTem = new Set(escolhidas.map(chaveDaEspecialidade));
  const esperando = aguardando.filter((n) => !jaTem.has(chaveDaEspecialidade(n)));
  // As que esperam continuam no cadastro: contam no limite.
  const cheio = escolhidas.length + esperando.length >= MAX_ESPECIALIDADES;

  const achadas = sugestoes.filter((s) => !jaTem.has(chaveDaEspecialidade(s)) && chaveDaEspecialidade(s).includes(chave));
  // Primeiro as que começam com o que foi digitado.
  if (chave) achadas.sort((a, b) => Number(chaveDaEspecialidade(b).startsWith(chave)) - Number(chaveDaEspecialidade(a).startsWith(chave)));
  const existe = jaTem.has(chave) || sugestoes.some((s) => chaveDaEspecialidade(s) === chave);
  const opcoes = [...achadas.map((nome) => ({ nome, nova: false })), ...(chave && !existe ? [{ nome: limpar(digitando), nova: true }] : [])];
  const aberta = !cheio && (foco || !!chave) && opcoes.length > 0;

  const adicionar = (texto: string) => {
    const k = chaveDaEspecialidade(texto);
    // Já existe com outra escrita: vale a da lista.
    const nome = sugestoes.find((s) => chaveDaEspecialidade(s) === k) ?? limpar(texto);
    aoMudar({ escolhidas: !k || jaTem.has(k) || cheio ? escolhidas : [...escolhidas, nome], digitando: '' });
    setMarcado(0);
  };

  const aoTeclar = (e: TextInputKeyPressEvent) => {
    const k = e.nativeEvent.key;
    if (k === 'ArrowDown') {
      e.preventDefault();
      setMarcado((m) => Math.min(m + 1, opcoes.length - 1));
    } else if (k === 'ArrowUp') {
      e.preventDefault();
      setMarcado((m) => Math.max(m - 1, 0));
    } else if (k === 'Enter' && chave) {
      e.preventDefault();
      // Texto igual a uma que já existe vale ela, mesmo com outra sugestão marcada antes.
      adicionar(existe && marcado === 0 ? digitando : (opcoes[marcado]?.nome ?? digitando));
    }
  };

  return (
    <View style={{ gap: esp[2] }}>
      <Text style={{ fontFamily: fonte.textoForte, fontSize: 13, color: c.texto }}>Especialidades (opcional)</Text>
      {escolhidas.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
          {escolhidas.map((nome) => (
            <View
              key={nome}
              style={{ flexDirection: 'row', alignItems: 'center', gap: esp[1], maxWidth: '100%', backgroundColor: c.destaqueSuave, borderRadius: raio.total, paddingVertical: 3, paddingLeft: 11, paddingRight: 6 }}>
              <Text style={{ flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 13, color: c.destaque }}>{nome}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Tirar ${nome}`}
                hitSlop={6}
                onPress={() => aoMudar({ escolhidas: escolhidas.filter((x) => x !== nome), digitando })}
                style={{ padding: 3 }}>
                <Icone nome="fechar" cor={c.destaque} tamanho={13} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {esperando.map((nome) => (
        <View key={nome} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2] }}>
          <Text style={{ flexShrink: 1, fontFamily: fonte.texto, fontSize: 13, color: c.textoSuave }}>{`${nome}: esperando o Cuidador aprovar a retirada no app`}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Manter ${nome}`}
            hitSlop={6}
            onPress={() => aoMudar({ escolhidas: [...escolhidas, nome], digitando })}>
            <Text style={{ fontFamily: fonte.textoForte, fontSize: 13, color: c.destaque }}>Desistir de tirar</Text>
          </Pressable>
        </View>
      ))}
      <Campo
        accessibilityLabel="Especialidades (opcional)"
        placeholder={cheio ? undefined : 'Ex.: Fisioterapia, Fonoaudiologia, Enfermagem'}
        ajuda={cheio ? `Limite de ${MAX_ESPECIALIDADES} especialidades por pessoa.` : 'Digite e escolha na lista. Se ainda não existir, tecle Enter para cadastrar. Vale em todas as clínicas em que a pessoa trabalha.'}
        value={digitando}
        editable={!cheio}
        maxLength={60}
        submitBehavior="submit"
        onChangeText={(t) => {
          aoMudar({ escolhidas, digitando: t });
          setMarcado(0);
        }}
        onFocus={() => setFoco(true)}
        onBlur={() => {
          setFoco(false);
          // Digitou inteira uma que já existe: vale como escolhida.
          if (chave && existe) adicionar(digitando);
        }}
        onKeyPress={aoTeclar}
      />
      {aberta ? (
        <View
          role={'listbox' as 'list'}
          aria-label="Especialidades cadastradas"
          // Clicar na lista não tira o cursor do campo.
          {...({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object)}
          style={{ borderWidth: 1, borderColor: c.borda, borderRadius: raio.m, backgroundColor: c.superficie, maxHeight: 200, overflow: 'hidden' }}>
          <ScrollView keyboardShouldPersistTaps="always">
            {opcoes.map((o, i) => (
              <Pressable
                key={o.nova ? '+nova' : o.nome}
                role="option"
                aria-selected={i === marcado}
                onPress={() => adicionar(o.nome)}
                onHoverIn={() => setMarcado(i)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingVertical: esp[2], paddingHorizontal: esp[3], backgroundColor: i === marcado ? c.superficie2 : 'transparent' }}>
                {o.nova ? <Icone nome="mais" cor={c.destaque} tamanho={15} /> : null}
                <Text style={{ flex: 1, fontFamily: o.nova ? fonte.textoForte : fonte.texto, fontSize: 14, color: o.nova ? c.destaque : c.texto }}>
                  {o.nova ? `Cadastrar "${o.nome}"` : o.nome}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
