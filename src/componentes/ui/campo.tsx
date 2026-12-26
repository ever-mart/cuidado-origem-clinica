/**
 * campo.tsx — campo de texto com rótulo, máscara (CPF, CNPJ, data, hora) e erro.
 */
import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio, tamanho, type Cores } from '@/tema/tokens';

/**
 * O destaque da caixa onde se digita, igual em todo o painel (Campo, seleção
 * digitável e caixa de escrever dos chats): fundo colorido e borda forte; com o
 * cursor dentro, borda na cor de destaque e um halo em volta. Campo só de
 * leitura fica cinza e com a borda clara, para não parecer que dá para digitar.
 */
export function caixaDeDigitacao(c: Cores, e: { foco?: boolean; erro?: boolean; soLeitura?: boolean }): ViewStyle {
  return {
    borderWidth: 1,
    borderColor: e.erro ? c.perigo : e.foco ? c.destaque : e.soLeitura ? c.borda : c.campoBorda,
    borderRadius: raio.m,
    backgroundColor: e.soLeitura ? c.superficie2 : e.foco ? c.superficie : c.campoFundo,
    boxShadow: e.foco ? `0 0 0 3px ${e.erro ? c.perigoSuave : c.destaqueSuave}` : undefined,
  };
}

export type Mascara = 'cpf' | 'cnpj' | 'data' | 'numero' | 'hora';

/**
 * Máscara progressiva de hora: "22" → "22", "220" → "22:0", "2200" → "22:00".
 * Começando por 3 a 9 já é a hora de um dígito: "830" → "08:30".
 */
function mascaraHora(d: string): string {
  const h = (/^[3-9]/.test(d) ? `0${d}` : d).slice(0, 4);
  return h.length <= 2 ? h : `${h.slice(0, 2)}:${h.slice(2)}`;
}

/** Completa a hora ao sair do campo: "8" → "08:00", "14" → "14:00", "22:3" → "22:30". */
export function completarHora(texto: string): string {
  const d = mascaraHora(texto.replace(/\D/g, '')).replace(/\D/g, '');
  if (d.length === 0) return '';
  if (d.length === 1) return `0${d}:00`;
  if (d.length === 2) return `${d}:00`;
  if (d.length === 3) return `${d.slice(0, 2)}:${d.slice(2)}0`;
  return `${d.slice(0, 2)}:${d.slice(2)}`;
}

/**
 * Máscara progressiva de CNPJ: "9746HE" → "97.46H.E". As 12 primeiras posições
 * podem ter letras (desde julho de 2026); os 2 dígitos finais são sempre números.
 */
function mascaraCnpj(texto: string): string {
  const t = texto.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const d = t.slice(0, 12) + t.slice(12).replace(/\D/g, '').slice(0, 2);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8), d.slice(8, 12), d.slice(12)].reduce(
    (saida, parte, i) => (parte ? saida + ['', '.', '.', '/', '-'][i] + parte : saida),
    ''
  );
}

export function aplicarMascara(texto: string, mascara: Mascara): string {
  const d = texto.replace(/\D/g, '');
  switch (mascara) {
    case 'cpf':
      return d.slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
    case 'cnpj':
      return mascaraCnpj(texto);
    case 'hora':
      return mascaraHora(d);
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
    <View style={{ gap: esp[1] + 2, flexGrow: 1, minWidth: 0 }}>
      {rotulo ? <Text style={{ fontFamily: fonte.textoForte, fontSize: 13, color: c.texto }}>{rotulo}</Text> : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: esp[2],
          ...caixaDeDigitacao(c, { foco, erro: !!erro, soLeitura: resto.editable === false }),
          paddingHorizontal: esp[3],
          minWidth: 0,
        }}>
        {icone ? <Icone nome={icone} cor={c.textoSuave} tamanho={17} /> : null}
        <TextInput
          accessibilityLabel={rotulo ?? resto.placeholder}
          placeholder={resto.placeholder ?? (mascara === 'hora' ? 'HH:MM' : undefined)}
          {...resto}
          value={value}
          onChangeText={(t) => onChangeText?.(mascara ? aplicarMascara(t, mascara) : t)}
          keyboardType={resto.keyboardType ?? (mascara && mascara !== 'cnpj' ? 'number-pad' : undefined)}
          maxLength={resto.maxLength ?? (mascara === 'hora' ? 5 : undefined)}
          onFocus={(e) => {
            setFoco(true);
            resto.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            if (mascara === 'hora' && value) {
              const completa = completarHora(value);
              if (completa !== value) onChangeText?.(completa);
            }
            resto.onBlur?.(e);
          }}
          placeholderTextColor={c.textoSuave}
          style={[{ flex: 1, minWidth: 0, width: '100%', paddingVertical: 9, fontFamily: fonte.texto, fontSize: tamanho.texto, color: c.texto, outlineStyle: 'none' } as object, resto.style]}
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
