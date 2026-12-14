/**
 * relatorios/index.tsx — "Relatórios" sem subitem: a lista dos relatórios que a
 * pessoa pode abrir (sem abrir nenhum sozinho). Horas para técnico e
 * administrativo; Eficiência e Semanal para técnico e profissional.
 */
import { router, type Href } from 'expo-router';
import { View } from 'react-native';

import { Cartao } from '@/componentes/ui/cartao';
import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

type Item = { titulo: string; texto: string; icone: NomeDoIcone; href: Href };

export default function Relatorios() {
  return (
    <ComClinica>
      {(c) => {
        const itens: Item[] = [];
        if (c.tecnico || c.administrativo) {
          itens.push({
            titulo: 'Horas trabalhadas',
            texto: 'Horas de cada cuidador no mês, com atrasos e horas extras. Base de pagamento para PJ e conferência para CLT.',
            icone: 'relogio',
            href: '/relatorios/horas' as Href,
          });
        }
        if (c.tecnico || c.profissional) {
          itens.push({
            titulo: 'Eficiência',
            texto: 'Nota e estrelas de cada cuidador nos últimos 30 dias, a nota da clínica e a evolução.',
            icone: 'estrela',
            href: '/relatorios/eficiencia' as Href,
          });
          itens.push({
            titulo: 'Semanal para a família',
            texto: 'Revise, comente e envie o relatório da semana de cada paciente para a família.',
            icone: 'pessoas',
            href: '/relatorios/semanal' as Href,
          });
        }
        return (
          <Pagina titulo="Relatórios" subtitulo="Escolha o relatório que quer abrir.">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
              {itens.map((i) => (
                <View key={i.titulo} style={{ flexGrow: 1, flexBasis: 300, maxWidth: 520 }}>
                  <ItemDoRelatorio item={i} />
                </View>
              ))}
            </View>
          </Pagina>
        );
      }}
    </ComClinica>
  );
}

function ItemDoRelatorio({ item }: { item: Item }) {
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
        <Icone nome="seta" cor={c.textoSuave} />
      </View>
    </Cartao>
  );
}
