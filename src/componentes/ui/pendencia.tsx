/**
 * pendencia.tsx — item da central de pendências: ícone no tom, título,
 * detalhe e a ação que resolve.
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { Texto } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { corDoTom, esp, raio, type Tom } from '@/tema/tokens';

export function Pendencia({ tom, icone, titulo, detalhe, acao, primeira }: { tom: Tom; icone: NomeDoIcone; titulo: string; detalhe?: string; acao?: ReactNode; primeira?: boolean }) {
  const c = useCores();
  const { cor, fundo } = corDoTom(c, tom);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: esp[3], paddingVertical: esp[3], borderTopWidth: primeira ? 0 : 1, borderTopColor: c.borda }}>
      <View style={{ width: 36, height: 36, borderRadius: raio.m, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nome={icone} cor={cor} />
      </View>
      <View style={{ flex: 1, minWidth: 200 }}>
        <Texto peso="forte">{titulo}</Texto>
        {detalhe ? <Texto suave>{detalhe}</Texto> : null}
      </View>
      {acao}
    </View>
  );
}
