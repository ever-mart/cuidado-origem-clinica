/**
 * etiqueta.tsx — situação com cor + ícone + texto (nunca só a cor).
 */
import { Text, View } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { corDoTom, fonte, raio, type Tom } from '@/tema/tokens';

const ICONE_DO_TOM: Record<Tom, NomeDoIcone> = { sucesso: 'ok', atencao: 'alerta', perigo: 'alerta', info: 'relogio', neutra: 'relogio' };

export function Etiqueta({ texto, tom, icone, pequena }: { texto: string; tom: Tom; icone?: NomeDoIcone | null; pequena?: boolean }) {
  const c = useCores();
  const { cor, fundo } = corDoTom(c, tom);
  const nome = icone === null ? null : (icone ?? ICONE_DO_TOM[tom]);
  if (pequena) {
    // Versão menor, para ficar ao lado de um título. Só o texto entra no alinhamento pela base
    // (o ícone fica centralizado), então quem usa alignItems: 'baseline' alinha pelo texto.
    return (
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, alignSelf: 'flex-start', backgroundColor: fundo, borderRadius: raio.total, paddingVertical: 1, paddingHorizontal: 7 }}>
        {nome ? (
          <View style={{ alignSelf: 'center' }}>
            <Icone nome={nome} cor={cor} tamanho={11} />
          </View>
        ) : null}
        <Text style={{ color: cor, fontFamily: fonte.textoForte, fontSize: 11 }}>{texto}</Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: fundo, borderRadius: raio.total, paddingVertical: 2, paddingHorizontal: 9 }}>
      {nome ? <Icone nome={nome} cor={cor} tamanho={13} /> : null}
      <Text style={{ color: cor, fontFamily: fonte.textoForte, fontSize: 12 }}>{texto}</Text>
    </View>
  );
}
