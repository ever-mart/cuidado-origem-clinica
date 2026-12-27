/**
 * mensagens/index.tsx — "Mensagens" sem subitem: escolher entre as mensagens
 * da Equipe e o Suporte Nexxiva, com as não lidas de cada um (como a lista de
 * Relatórios). Só o responsável técnico e o administrativo; o profissional,
 * que só tem o Suporte Nexxiva (19/12/2026), vai direto para ele.
 */
import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { ehDaGestao, SoGestao } from '@/componentes/chat/so-gestao';
import { Cartao } from '@/componentes/ui/cartao';
import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { resumoDasMensagens, type ResumoDasMensagens } from '@/servidor/chats';
import type { MinhaClinica } from '@/servidor/clinica';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio } from '@/tema/tokens';

type Item = { titulo: string; texto: string; icone: NomeDoIcone; href: Href; naoLidas: number };

function Lista({ clinica }: { clinica: MinhaClinica }) {
  const [resumo, setResumo] = useState<ResumoDasMensagens | null>(null);
  useFocusEffect(
    useCallback(() => {
      void resumoDasMensagens(clinica.id).then(setResumo, () => undefined);
    }, [clinica.id])
  );
  const itens: Item[] = [
    {
      titulo: 'Equipe',
      texto: 'Conversas com cada coordenador de cuidados e cuidador da clínica: escala, dúvidas e avisos.',
      icone: 'pessoas',
      href: '/mensagens/equipe' as Href,
      naoLidas: resumo?.equipe ?? 0,
    },
    {
      titulo: 'Suporte Nexxiva',
      texto: 'A conversa da clínica com a Nexxiva: dúvidas sobre o painel e o app, com o assistente ou uma pessoa da equipe.',
      icone: 'convite',
      href: '/mensagens/suporte' as Href,
      naoLidas: resumo?.suporte ?? 0,
    },
  ];
  return (
    <Pagina titulo="Mensagens" subtitulo="Escolha a conversa que quer abrir.">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
        {itens.map((i) => (
          <View key={i.titulo} style={{ flexGrow: 1, flexBasis: 300, maxWidth: 520 }}>
            <ItemDaLista item={i} />
          </View>
        ))}
      </View>
    </Pagina>
  );
}

function ItemDaLista({ item }: { item: Item }) {
  const c = useCores();
  return (
    <Cartao onPress={() => router.push(item.href)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[4] }}>
        <View style={{ width: 44, height: 44, borderRadius: raio.m, backgroundColor: c.destaqueSuave, alignItems: 'center', justifyContent: 'center' }}>
          <Icone nome={item.icone} cor={c.destaque} />
        </View>
        <View style={{ flex: 1, gap: esp[1] }}>
          <Texto peso="forte">{item.titulo}</Texto>
          <Texto suave pequeno>
            {item.texto}
          </Texto>
        </View>
        {item.naoLidas > 0 ? (
          <View accessibilityLabel={`${item.naoLidas} não lidas`} style={{ backgroundColor: c.perigo, borderRadius: raio.total, paddingHorizontal: 7 }}>
            <Text style={{ color: '#FFFFFF', fontFamily: fonte.textoNegrito, fontSize: 11 }}>{item.naoLidas}</Text>
          </View>
        ) : null}
        <Icone nome="seta" cor={c.textoSuave} />
      </View>
    </Cartao>
  );
}

export default function TelaMensagens() {
  return <SoGestao suporte>{(clinica) => (ehDaGestao(clinica) ? <Lista clinica={clinica} /> : <Redirect href={'/mensagens/suporte' as Href} />)}</SoGestao>;
}
