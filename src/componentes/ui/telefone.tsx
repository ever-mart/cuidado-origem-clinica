/**
 * telefone.tsx — telefone no formato do app ({ddi, numero, whatsapp}) com o
 * link certo: WhatsApp (https://wa.me/55DDDNUMERO) quando o número tem
 * WhatsApp, ligação (tel:) quando não tem. As regras vêm do app.
 */
import { Linking, Pressable, Text } from 'react-native';

import { Icone } from '@/componentes/ui/icone';
import { linkLigar, linkWhatsApp, mascararTelefone, type Telefone } from '@/regras/campos/mascaras';
import { useCores } from '@/tema/tema';
import { esp, fonte } from '@/tema/tokens';

export type { Telefone };
export { lerTelefone } from '@/regras/cadastros/pessoas';

/** O número com o link (WhatsApp ou ligação). */
export function LinkTelefone({ telefone, rotulo }: { telefone: Telefone; rotulo?: string }) {
  const c = useCores();
  const cor = telefone.whatsapp ? c.sucesso : c.destaque;
  const texto = `${rotulo ? `${rotulo}: ` : ''}${mascararTelefone(telefone.numero, telefone.ddi)}`;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${texto}, ${telefone.whatsapp ? 'abrir no WhatsApp' : 'ligar'}`}
      onPress={() => void Linking.openURL(telefone.whatsapp ? linkWhatsApp(telefone) : linkLigar(telefone))}
      style={{ flexDirection: 'row', alignItems: 'center', gap: esp[1], alignSelf: 'flex-start' }}>
      <Icone nome={telefone.whatsapp ? 'whatsapp' : 'telefone'} cor={cor} tamanho={15} />
      <Text style={{ fontFamily: fonte.textoMedio, fontSize: 13, color: cor, textDecorationLine: 'underline' }}>{texto}</Text>
    </Pressable>
  );
}
