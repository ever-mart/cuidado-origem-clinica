/**
 * campo.tsx — campo de texto com rótulo, máscara (CPF, CNPJ, data) e erro.
 */
import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio, tamanho } from '@/tema/tokens';

export type Mascara = 'cpf' | 'cnpj' | 'data' | 'numero';

export function aplicarMascara(texto: string, mascara: Mascara): string {
  const d = texto.replace(/\D/g, '');
  switch (mascara) {
    case 'cpf':
      return d.slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
    case 'cnpj':
      return d
        .slice(0, 14)
        .replace(/^(\d{2})(\d)/, '$1.$2')
        .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
        .replace(/\.(\d{3})(\d)/, '.$1/$2')
        .replace(/(\d{4})(\d)/, '$1-$2');
    case 'data':
      return d.slice(0, 8).replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2})\/(\d{2})(\d)/, '$1/$2/$3');
    default:
      return d;
  }
}

export function Campo({
  rotulo,
  mascara,
  erro,
  ajuda,
  icone,
  value,
  onChangeText,
  ...resto
}: TextInputProps & { rotulo?: string; mascara?: Mascara; erro?: string | null; ajuda?: string; icone?: NomeDoIcone }) {
  const c = useCores();
  const [foco, setFoco] = useState(false);
  return (
    <View style={{ gap: esp[1] + 2, flexGrow: 1 }}>
      {rotulo ? <Text style={{ fontFamily: fonte.textoForte, fontSize: 13, color: c.texto }}>{rotulo}</Text> : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: esp[2],
          borderWidth: 1,
          borderColor: erro ? c.perigo : foco ? c.destaque : c.borda,
          borderRadius: raio.m,
          backgroundColor: resto.editable === false ? c.superficie2 : c.superficie,
          paddingHorizontal: esp[3],
        }}>
        {icone ? <Icone nome={icone} cor={c.textoSuave} tamanho={17} /> : null}
        <TextInput
          accessibilityLabel={rotulo ?? resto.placeholder}
          {...resto}
          value={value}
          onChangeText={(t) => onChangeText?.(mascara ? aplicarMascara(t, mascara) : t)}
          keyboardType={resto.keyboardType ?? (mascara ? 'number-pad' : undefined)}
          onFocus={(e) => {
            setFoco(true);
            resto.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            resto.onBlur?.(e);
          }}
          placeholderTextColor={c.textoSuave}
          style={[{ flex: 1, paddingVertical: 9, fontFamily: fonte.texto, fontSize: tamanho.texto, color: c.texto, outlineStyle: 'none' } as object, resto.style]}
        />
      </View>
      {erro ? (
        <Text style={{ color: c.perigo, fontFamily: fonte.textoMedio, fontSize: 12 }}>{erro}</Text>
      ) : ajuda ? (
        <Text style={{ color: c.textoSuave, fontFamily: fonte.texto, fontSize: 12 }}>{ajuda}</Text>
      ) : null}
    </View>
  );
}
