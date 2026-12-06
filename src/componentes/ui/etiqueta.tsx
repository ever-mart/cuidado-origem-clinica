/**
 * etiqueta.tsx — situação com cor + ícone + texto (nunca só a cor).
 */
import { Text, View } from 'react-native';

import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { corDoTom, fonte, raio, type Tom } from '@/tema/tokens';

const ICONE_DO_TOM: Record<Tom, NomeDoIcone> = { sucesso: 'ok', atencao: 'alerta', perigo: 'alerta', info: 'relogio', neutra: 'relogio' };

export function Etiqueta({ texto, tom, icone }: { texto: string; tom: Tom; icone?: NomeDoIcone | null }) {
  const c = useCores();
  const { cor, fundo } = corDoTom(c, tom);
  const nome = icone === null ? null : (icone ?? ICONE_DO_TOM[tom]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: fundo, borderRadius: raio.total, paddingVertical: 2, paddingHorizontal: 9 }}>
      {nome ? <Icone nome={nome} cor={cor} tamanho={13} /> : null}
      <Text style={{ color: cor, fontFamily: fonte.textoForte, fontSize: 12 }}>{texto}</Text>
    </View>
  );
}
