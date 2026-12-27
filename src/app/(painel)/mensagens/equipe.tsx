/**
 * mensagens/equipe.tsx — Mensagens › Equipe (chat da equipe, tela C2).
 *
 * Uma conversa com cada profissional e cuidador da clínica (no app, menu ⋮ →
 * "Chat com a clínica"). Respondem o técnico e o administrativo; o nome de
 * quem respondeu aparece. A família não vê. Com a tela aberta, confere
 * mensagens novas a cada 20 segundos.
 *
 * 19/12/2026: antes era uma aba da tela Mensagens; agora é um subitem do menu.
 * A conversa ocupa a altura da janela (só a lista de mensagens rola).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { Conversa, ItemDeConversa, useAlturaDaConversa } from '@/componentes/chat/conversa';
import { LimparConversa } from '@/componentes/chat/limpar-conversa';
import { SoGestao } from '@/componentes/chat/so-gestao';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { BotaoIcone } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Pagina } from '@/componentes/ui/pagina';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  conversaComMembro,
  conversasDaEquipe,
  limparConversaComMembro,
  responderMembro,
  type ConversaDaEquipe,
  type MensagemDaEquipe,
} from '@/servidor/chats';
import { esp, quebra } from '@/tema/tokens';

const funcaoDo = (m: ConversaDaEquipe) => (m.profissional && m.cuidador ? 'Coordenador de Cuidados e cuidador' : m.profissional ? 'Coordenador de Cuidados' : 'Cuidador');

/** O que fica em volta do cartão da conversa, fora a área das mensagens (cartão, título e caixa de escrever). */
const CARTAO_EM_VOLTA = 140;

function ChatDaEquipe({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const { width } = useWindowDimensions();
  const estreito = width < quebra.tablet;
  // Barra de cima, título e subtítulo da página e margens, mais o cartão.
  const altura = useAlturaDaConversa((width < quebra.celular ? 260 : 210) + CARTAO_EM_VOLTA);
  const [lista, setLista] = useState<ConversaDaEquipe[] | null>(null);
  const [membro, setMembro] = useState<string | null>(null);
  const [mensagens, setMensagens] = useState<MensagemDaEquipe[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const l = await conversasDaEquipe(clinica.id);
      setLista(l);
      if (membro) setMensagens(await conversaComMembro(clinica.id, membro));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [clinica.id, membro]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
      const t = setInterval(() => void carregar(), 20_000);
      return () => clearInterval(t);
    }, [carregar])
  );

  if (!lista) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}</Cartao>;
  if (lista.length === 0) {
    return (
      <Cartao>
        <EstadoVazio icone="pessoas" titulo="Ninguém na equipe ainda" texto="Quando a clínica tiver coordenadores de cuidados e cuidadores, as conversas com eles aparecem aqui." />
      </Cartao>
    );
  }
  const atual = lista.find((x) => x.membroId === membro) ?? null;

  const itens = lista.map((m) => (
    <ItemDeConversa
      key={m.membroId}
      nome={m.nome}
      detalhe={m.previa ?? funcaoDo(m)}
      naoLidas={m.naoLidas}
      ativo={m.membroId === membro}
      avatar={<Avatar nome={m.nome} chave={m.membroId} tamanho={30} />}
      aoEscolher={() => {
        setMembro(m.membroId);
        setMensagens([]);
        void conversaComMembro(clinica.id, m.membroId).then(setMensagens, (e: unknown) => setErro(e instanceof Error ? e.message : String(e)));
        setLista((l) => (l ?? []).map((x) => (x.membroId === m.membroId ? { ...x, naoLidas: 0 } : x)));
      }}
    />
  ));

  // No computador, a lista tem a mesma altura da conversa e rola sozinha.
  const listaDeConversas = estreito ? (
    <Cartao gap={esp[1]}>{itens}</Cartao>
  ) : (
    <Cartao gap={0}>
      <ScrollView style={{ height: altura + CARTAO_EM_VOLTA - 2 * esp[4] - 2 }} contentContainerStyle={{ gap: esp[1] }}>
        {itens}
      </ScrollView>
    </Cartao>
  );

  const baloes = atual
    ? mensagens.map((m) => ({
        id: m.id,
        minha: m.daClinica,
        autor: m.daClinica ? `${m.autor ?? 'Clínica'} · ${clinica.nome}` : atual.nome,
        texto: m.texto,
        em: m.em,
      }))
    : [];

  const conversa = atual ? (
    <Cartao
      titulo={`${atual.nome} · ${funcaoDo(atual)}`}
      acao={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[1] }}>
          <LimparConversa
            titulo={`Conversa com ${atual.nome}`}
            quemContinuaVendo={`${atual.nome.split(' ')[0]} continua vendo a conversa no app.`}
            clinica={{ id: clinica.id, nome: clinica.nome }}
            mensagens={baloes}
            aoLimpar={async (ate) => {
              await limparConversaComMembro(clinica.id, atual.membroId, ate);
              await carregar();
              setMensagens(await conversaComMembro(clinica.id, atual.membroId));
            }}
          />
          {estreito ? <BotaoIcone icone="fechar" rotulo="Voltar para a lista" onPress={() => setMembro(null)} /> : null}
        </View>
      }
      gap={esp[2]}>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Conversa
        baloes={baloes}
        vazio={`Nenhuma mensagem com ${atual.nome.split(' ')[0]} ainda.`}
        altura={altura}
        podeEscrever
        placeholder={`Escreva para ${atual.nome.split(' ')[0]}…`}
        aoEnviar={async (texto) => {
          try {
            await responderMembro(clinica.id, atual.membroId, texto);
            setMensagens(await conversaComMembro(clinica.id, atual.membroId));
          } catch (e) {
            avisar(e instanceof Error ? e.message : String(e), 'erro');
            throw e;
          }
        }}
      />
    </Cartao>
  ) : (
    <Cartao>
      <EstadoVazio icone="convite" titulo="Escolha uma conversa" texto="Assuntos da equipe com a clínica: escala, dúvidas e avisos." />
    </Cartao>
  );

  if (estreito) return atual ? conversa : listaDeConversas;
  return (
    <View style={{ flexDirection: 'row', gap: esp[4], alignItems: 'flex-start' }}>
      <View style={{ width: 300 }}>{listaDeConversas}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{conversa}</View>
    </View>
  );
}

export default function TelaMensagensDaEquipe() {
  return (
    <SoGestao>
      {(clinica) => (
        <Pagina
          titulo="Mensagens da equipe"
          subtitulo="Conversas com os coordenadores de cuidados e cuidadores. No app, eles leem e respondem em menu ⋮ → Chat com a clínica e recebem um aviso no celular. A família não vê.">
          <ChatDaEquipe clinica={clinica} />
        </Pagina>
      )}
    </SoGestao>
  );
}
