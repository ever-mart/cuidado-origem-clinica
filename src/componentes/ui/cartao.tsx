/**
 * cartao.tsx — Cartao (com título e ação opcionais) e Indicador (número do dia).
 */
import type { ReactNode } from 'react';
import { Pressable, Text, View, type PressableStateCallbackType } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio, tamanho, type Tom } from '@/tema/tokens';

type Estado = PressableStateCallbackType & { hovered?: boolean };

export function Cartao({
  children,
  titulo,
  acao,
  onPress,
  semRespiro,
  gap = esp[3],
}: {
  children: ReactNode;
  titulo?: string;
  acao?: ReactNode;
  onPress?: () => void;
  semRespiro?: boolean;
  gap?: number;
}) {
  const c = useCores();
  const base = {
    backgroundColor: c.superficie,
    borderWidth: 1,
    borderColor: c.borda,
    borderRadius: raio.g,
    paddingVertical: semRespiro ? 0 : esp[4],
    paddingHorizontal: semRespiro ? 0 : esp[5],
    gap,
    overflow: 'hidden' as const,
  };
  const cabecalho =
    titulo || acao ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: esp[3], paddingHorizontal: semRespiro ? esp[5] : 0, paddingTop: semRespiro ? esp[4] : 0 }}>
        {titulo ? <Titulo nivel={2}>{titulo}</Titulo> : <View />}
        {acao}
      </View>
    ) : null;
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={(s: Estado) => [base, { borderColor: s.hovered ? c.destaque : c.borda }]}>
        {cabecalho}
        {children}
      </Pressable>
    );
  }
  return (
    <View style={base}>
      {cabecalho}
      {children}
    </View>
  );
}

export function Indicador({
  rotulo,
  valor,
  detalhe,
  icone,
  tom,
  onPress,
}: {
  rotulo: string;
  valor: string | number;
  detalhe?: string;
  icone: NomeDoIcone;
  tom?: Tom;
  /** Com onPress, o cartão abre o detalhe (seta no canto e borda ao passar o mouse). */
  onPress?: () => void;
}) {
  const c = useCores();
  const corValor = tom === 'perigo' ? c.perigo : tom === 'atencao' ? c.atencao : tom === 'sucesso' ? c.sucesso : c.texto;
  const base = { flex: 1, minWidth: 180, backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, padding: esp[4], gap: esp[1] };
  const conteudo = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
        <Icone nome={icone} cor={c.textoSuave} tamanho={17} />
        <Texto suave peso="medio" estilo={{ flex: 1 }}>
          {rotulo}
        </Texto>
        {onPress ? <Icone nome="seta" cor={c.textoSuave} tamanho={16} /> : null}
      </View>
      <Text style={{ fontFamily: fonte.titulo, fontSize: tamanho.indicador, color: corValor }}>{valor}</Text>
      {detalhe ? <Texto suave>{detalhe}</Texto> : null}
    </>
  );
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${rotulo}: ${valor}. Abrir`}
        onPress={onPress}
        style={(s: Estado) => [base, { borderColor: s.hovered ? c.destaque : c.borda, opacity: s.pressed ? 0.85 : 1 }]}>
        {conteudo}
      </Pressable>
    );
  }
  return <View style={base}>{conteudo}</View>;
}
