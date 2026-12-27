/**
 * moldura.tsx — Moldura do painel: MenuLateral (recolhe no computador, vira
 * gaveta no celular) + BarraSuperior (nome da clínica, tema, assistente de
 * passo a passo, pessoa) + a tela.
 */
import { router, usePathname, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, useWindowDimensions, type PressableStateCallbackType } from 'react-native';

import { Avatar } from '@/componentes/ui/avatar';
import { BotaoIcone } from '@/componentes/ui/botao';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { IconeDaMarca, LogoHorizontal } from '@/componentes/ui/marca';
import { Texto } from '@/componentes/ui/texto';
import { useTema } from '@/tema/tema';
import { esp, fonte, quebra, raio, type Cores } from '@/tema/tokens';

/** `subitens`: as páginas do item (ex.: Relatórios › Horas trabalhadas), mostradas logo abaixo dele. */
export type ItemDoMenu = { rotulo: string; icone: NomeDoIcone; href: Href; contador?: number; subitens?: { rotulo: string; href: Href; contador?: number }[] };

function SubitemMenu({ rotulo, ativo, contador, c, aoIr }: { rotulo: string; ativo: boolean; contador?: number; c: Cores; aoIr: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={rotulo}
      aria-current={ativo ? 'page' : undefined}
      onPress={aoIr}
      style={(s: Estado) => ({
        paddingVertical: 7,
        paddingLeft: esp[3] + 18 + esp[3],
        paddingRight: esp[3],
        borderRadius: raio.m,
        backgroundColor: ativo || s.hovered ? c.lateralAtivo : 'transparent',
        flexDirection: 'row',
        alignItems: 'center',
        gap: esp[2],
      })}>
      <Text style={{ color: ativo ? '#FFFFFF' : c.lateralTexto, fontFamily: ativo ? fonte.textoForte : fonte.texto, fontSize: 13, flex: 1 }}>{rotulo}</Text>
      {contador ? (
        <View style={{ backgroundColor: c.perigo, borderRadius: raio.total, paddingHorizontal: 7 }}>
          <Text style={{ color: '#FFFFFF', fontFamily: fonte.textoNegrito, fontSize: 11 }}>{contador}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

type Estado = PressableStateCallbackType & { hovered?: boolean };

function ItemMenu({ item, ativo, recolhido, c, aoIr }: { item: ItemDoMenu; ativo: boolean; recolhido: boolean; c: Cores; aoIr: () => void }) {
  // Menu recolhido: o nome aparece numa dica à direita do ícone (26/12/2026).
  const [dica, setDica] = useState(false);
  return (
    <View style={{ position: 'relative', zIndex: dica ? 20 : undefined }}>
      <Pressable
      accessibilityRole="link"
      accessibilityLabel={item.rotulo}
      aria-current={ativo ? 'page' : undefined}
      onPress={aoIr}
      onHoverIn={() => setDica(true)}
      onHoverOut={() => setDica(false)}
      onFocus={() => setDica(true)}
      onBlur={() => setDica(false)}
      style={(s: Estado) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: recolhido ? 'center' : 'flex-start',
        gap: esp[3],
        paddingVertical: 9,
        paddingHorizontal: esp[3],
        borderRadius: raio.m,
        backgroundColor: ativo || s.hovered ? c.lateralAtivo : 'transparent',
        borderLeftWidth: 3,
        borderLeftColor: ativo ? c.destaque : 'transparent',
      })}>
      <Icone nome={item.icone} cor={ativo ? '#FFFFFF' : c.lateralTexto} />
      {!recolhido ? <Text style={{ color: ativo ? '#FFFFFF' : c.lateralTexto, fontFamily: fonte.textoMedio, fontSize: 14, flex: 1 }}>{item.rotulo}</Text> : null}
      {!recolhido && item.contador ? (
        <View style={{ backgroundColor: c.perigo, borderRadius: raio.total, paddingHorizontal: 7 }}>
          <Text style={{ color: '#FFFFFF', fontFamily: fonte.textoNegrito, fontSize: 11 }}>{item.contador}</Text>
        </View>
      ) : null}
      </Pressable>
      {recolhido && dica ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 56, top: 8, paddingHorizontal: esp[2], paddingVertical: 4, borderRadius: raio.p, backgroundColor: c.texto }}>
          <Text style={{ color: c.superficie, fontFamily: fonte.textoMedio, fontSize: 12, whiteSpace: 'nowrap' } as object} numberOfLines={1}>
            {item.contador ? `${item.rotulo} (${item.contador})` : item.rotulo}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function MenuLateral(props: {
  itens: ItemDoMenu[];
  rodape?: ReactNode;
  recolhido: boolean;
  aoRecolher?: () => void;
  aoIr: () => void;
}) {
  const { cores: c } = useTema();
  const caminho = usePathname();
  return (
    <View role="navigation" aria-label="Menu principal" style={{ backgroundColor: c.lateral, width: props.recolhido ? 72 : 248, height: '100%', paddingVertical: esp[4], paddingHorizontal: esp[3], gap: esp[2], zIndex: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingHorizontal: esp[2], paddingBottom: esp[4], justifyContent: props.recolhido ? 'center' : 'flex-start' }}>
        {props.recolhido ? <IconeDaMarca tamanho={32} /> : <LogoHorizontal negativo largura={200} />}
      </View>
      {props.itens.map((item) => {
        const destino = typeof item.href === 'string' ? item.href : '';
        const ativo = destino === '/' ? caminho === '/' : caminho.startsWith(destino);
        const ir = (href: Href) => {
          router.navigate(href);
          props.aoIr();
        };
        // Os subitens só aparecem (menu aberto) quando se está numa página do item; ir para outro item fecha.
        // Clicar no item abre a página dele (ex.: a lista de Relatórios), não o primeiro subitem.
        const subitens = item.subitens ?? [];
        const abertos = !props.recolhido && ativo ? subitens : [];
        return (
          <View key={item.rotulo} style={{ gap: 2 }}>
            <ItemMenu item={item} ativo={ativo && (!abertos.length || caminho === destino)} recolhido={props.recolhido} c={c} aoIr={() => ir(item.href)} />
            {abertos.map((sub) => {
              const d = typeof sub.href === 'string' ? sub.href : '';
              return <SubitemMenu key={sub.rotulo} rotulo={sub.rotulo} ativo={caminho.startsWith(d)} contador={sub.contador} c={c} aoIr={() => ir(sub.href)} />;
            })}
          </View>
        );
      })}
      <View style={{ marginTop: 'auto', gap: esp[2] }}>
        {!props.recolhido ? props.rodape : null}
        {props.aoRecolher ? (
          <ItemMenu
            item={{ rotulo: props.recolhido ? 'Abrir menu' : 'Recolher menu', icone: props.recolhido ? 'expandir' : 'recolher', href: '/' }}
            ativo={false}
            recolhido={props.recolhido}
            c={c}
            aoIr={props.aoRecolher}
          />
        ) : null}
      </View>
    </View>
  );
}

/** A clínica atual, no topo da tela (18/12/2026: antes ficava no rodapé do menu). */
export type ClinicaNoTopo = { nome: string; situacao: string; tom: 'sucesso' | 'atencao' | 'perigo' };

export function Moldura(props: {
  itens: ItemDoMenu[];
  rodapeDoMenu?: ReactNode;
  clinica?: ClinicaNoTopo | null;
  pessoa: { nome: string; detalhe: string };
  aoSair: () => void;
  /** Abre o assistente de passo a passo (ícone da barra de cima). Sem clínica, o ícone não aparece. */
  aoAbrirAssistente?: () => void;
  children: ReactNode;
}) {
  const { cores: c, escuro, escolher } = useTema();
  const { width } = useWindowDimensions();
  const noPerfil = usePathname().startsWith('/perfil');
  const celular = width < quebra.celular;
  const [recolhido, setRecolhido] = useState(false);
  const [gavetaAberta, setGavetaAberta] = useState(false);

  const menu = (
    <MenuLateral itens={props.itens} rodape={props.rodapeDoMenu} recolhido={!celular && recolhido} aoRecolher={celular ? undefined : () => setRecolhido((r) => !r)} aoIr={() => setGavetaAberta(false)} />
  );

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.fundo, height: '100%' as unknown as number }}>
      {!celular ? menu : null}
      {celular && gavetaAberta ? (
        <View style={{ position: 'fixed' as 'absolute', inset: 0, zIndex: 30, flexDirection: 'row' } as object}>
          {menu}
          <Pressable accessibilityLabel="Fechar menu" onPress={() => setGavetaAberta(false)} style={{ flex: 1, backgroundColor: c.veu }} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ height: 60, flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingHorizontal: celular ? esp[3] : esp[5], backgroundColor: c.superficie, borderBottomWidth: 1, borderBottomColor: c.borda, zIndex: 10 }}>
          {celular ? <BotaoIcone icone="menu" rotulo="Abrir menu" onPress={() => setGavetaAberta(true)} /> : null}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            {props.clinica ? (
              <>
                <Text style={{ color: c.texto, fontFamily: fonte.titulo, fontSize: celular ? 17 : 22, lineHeight: celular ? undefined : 26 }} numberOfLines={1}>
                  {props.clinica.nome}
                </Text>
                {/* Selo de status pequeno, abaixo do nome e alinhado à esquerda com ele. */}
                {!celular ? <Etiqueta texto={props.clinica.situacao} tom={props.clinica.tom} pequena /> : null}
              </>
            ) : null}
          </View>
          <BotaoIcone icone={escuro ? 'sol' : 'lua'} rotulo={escuro ? 'Usar o tema claro' : 'Usar o tema escuro'} onPress={() => escolher(escuro ? 'claro' : 'escuro')} />
          {/* Assistente de passo a passo no lugar de Configurações (26/12/2026; Configurações continua no menu). */}
          {props.aoAbrirAssistente ? <BotaoIcone icone="assistente" rotulo="Abrir o assistente de passo a passo" onPress={props.aoAbrirAssistente} /> : null}
          {/* Clicar no próprio nome abre o Perfil (26/12/2026). */}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${props.pessoa.nome}, abrir o meu perfil`}
            aria-current={noPerfil ? 'page' : undefined}
            onPress={() => router.navigate('/perfil' as Href)}
            style={(s: Estado) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: esp[2],
              marginLeft: esp[1],
              paddingVertical: esp[1],
              paddingHorizontal: esp[2],
              borderRadius: raio.m,
              backgroundColor: noPerfil || s.hovered ? c.superficie2 : 'transparent',
            })}>
            <Avatar nome={props.pessoa.nome} />
            {!celular ? (
              <View>
                <Texto peso="forte" linhas={1}>
                  {props.pessoa.nome}
                </Texto>
                <Texto suave pequeno linhas={1}>
                  {props.pessoa.detalhe}
                </Texto>
              </View>
            ) : null}
          </Pressable>
          <BotaoIcone icone="sair" rotulo="Sair" dica="esquerda" onPress={props.aoSair} />
        </View>
        <View style={{ flex: 1 }}>{props.children}</View>
      </View>
    </View>
  );
}
