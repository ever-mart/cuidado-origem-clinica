/**
 * selecao-digitavel.tsx — caixa de seleção em que se digita para filtrar
 * (ex.: escolher o paciente na tela Escalas; pedido do Everson em 20/12/2026).
 * Clicar abre a lista; digitar filtra (sem diferença de acento ou maiúscula);
 * setas sobem e descem, Enter escolhe, Esc fecha.
 */
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, type TextInputKeyPressEvent } from 'react-native';

import { Icone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio, tamanho } from '@/tema/tokens';

export const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function SelecaoDigitavel<T extends string>(props: {
  rotulo: string;
  opcoes: readonly { rotulo: string; valor: T }[];
  valor: T;
  aoEscolher: (v: T) => void;
  largura?: number;
}) {
  const c = useCores();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [marcado, setMarcado] = useState(0);
  const atual = props.opcoes.find((o) => o.valor === props.valor);
  const busca = normalizar(texto);
  const lista = busca ? props.opcoes.filter((o) => normalizar(o.rotulo).includes(busca)) : props.opcoes;

  const escolher = (v: T) => {
    props.aoEscolher(v);
    setAberto(false);
    setTexto('');
  };

  const aoTeclar = (e: TextInputKeyPressEvent) => {
    const k = e.nativeEvent.key;
    if (k === 'ArrowDown') {
      e.preventDefault();
      setAberto(true);
      setMarcado((m) => Math.min(m + 1, lista.length - 1));
    } else if (k === 'ArrowUp') {
      e.preventDefault();
      setMarcado((m) => Math.max(m - 1, 0));
    } else if (k === 'Enter') {
      const o = lista[marcado];
      if (o) escolher(o.valor);
    } else if (k === 'Escape') {
      setAberto(false);
      setTexto('');
    }
  };

  return (
    <View style={{ width: props.largura ?? 280, maxWidth: '100%', zIndex: aberto ? 20 : 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: esp[2],
          borderWidth: 1,
          borderColor: aberto ? c.destaque : c.borda,
          borderRadius: raio.m,
          backgroundColor: c.superficie,
          paddingHorizontal: esp[3],
        }}>
        <Icone nome="busca" cor={c.textoSuave} tamanho={16} />
        <TextInput
          accessibilityLabel={props.rotulo}
          role="combobox"
          aria-expanded={aberto}
          value={aberto ? texto : (atual?.rotulo ?? '')}
          placeholder={aberto ? (atual?.rotulo ?? 'Digite para buscar') : undefined}
          placeholderTextColor={c.textoSuave}
          onChangeText={(t) => {
            setTexto(t);
            setMarcado(0);
            setAberto(true);
          }}
          onFocus={() => {
            setAberto(true);
            setTexto('');
            setMarcado(Math.max(0, props.opcoes.findIndex((o) => o.valor === props.valor)));
          }}
          onBlur={() => {
            setAberto(false);
            setTexto('');
          }}
          onKeyPress={aoTeclar}
          style={{ flex: 1, minWidth: 0, paddingVertical: 9, fontFamily: fonte.texto, fontSize: tamanho.texto, color: c.texto, outlineStyle: 'none' } as object}
        />
        <Icone nome={aberto ? 'acima' : 'abaixo'} cor={c.textoSuave} tamanho={16} />
      </View>
      {aberto ? (
        <View
          role={'listbox' as 'list'}
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: esp[1],
            backgroundColor: c.superficie,
            borderWidth: 1,
            borderColor: c.borda,
            borderRadius: raio.m,
            boxShadow: `0 12px 32px ${c.sombra}`,
            maxHeight: 280,
            overflow: 'hidden',
          } as object}>
          <ScrollView keyboardShouldPersistTaps="always">
            {lista.length === 0 ? (
              <Text style={{ padding: esp[3], fontFamily: fonte.texto, fontSize: 13, color: c.textoSuave }}>Nada encontrado</Text>
            ) : (
              lista.map((o, i) => {
                const ativo = o.valor === props.valor;
                return (
                  <Pressable
                    key={o.valor}
                    role="option"
                    aria-selected={ativo}
                    // Escolhe já no apertar do mouse, antes de o campo perder o foco e fechar a lista.
                    onPressIn={() => escolher(o.valor)}
                    onHoverIn={() => setMarcado(i)}
                    style={{ paddingVertical: esp[2], paddingHorizontal: esp[3], backgroundColor: i === marcado ? c.superficie2 : 'transparent', flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
                    <Text style={{ flex: 1, fontFamily: ativo ? fonte.textoForte : fonte.texto, fontSize: 14, color: ativo ? c.destaque : c.texto }}>{o.rotulo}</Text>
                    {ativo ? <Icone nome="ok" cor={c.destaque} tamanho={15} /> : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
