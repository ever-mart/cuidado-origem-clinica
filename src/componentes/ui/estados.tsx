/**
 * estados.tsx — Esqueleto (no lugar de "Carregando…") e EstadoVazio (sempre
 * com o próximo passo).
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

export function Esqueleto({ linhas = 3, altura = 14 }: { linhas?: number; altura?: number }) {
  const c = useCores();
  return (
    <View accessibilityLabel="Carregando" style={{ gap: esp[3] }}>
      {Array.from({ length: linhas }, (_, i) => (
        <View key={i} style={{ height: altura, width: `${[92, 76, 84, 60][i % 4]}%`, borderRadius: raio.p, backgroundColor: c.superficie2 }} />
      ))}
    </View>
  );
}

export function EstadoVazio({ icone, titulo, texto, acao }: { icone: NomeDoIcone; titulo: string; texto?: string; acao?: ReactNode }) {
  const c = useCores();
  return (
    <View style={{ alignItems: 'center', gap: esp[3], paddingVertical: esp[6], paddingHorizontal: esp[4] }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.superficie2, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nome={icone} cor={c.textoSuave} tamanho={22} />
      </View>
      <Titulo nivel={3}>{titulo}</Titulo>
      {texto ? (
        <Texto suave estilo={{ textAlign: 'center', maxWidth: 440 }}>
          {texto}
        </Texto>
      ) : null}
      {acao}
    </View>
  );
}
