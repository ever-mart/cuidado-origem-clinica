/**
 * mensagens.tsx — Mensagens (chats das clínicas, telas C2 e C3).
 *
 *  - Equipe: uma conversa com cada profissional e cuidador da clínica (no app,
 *    menu ⋮ → "Chat com a clínica"). Respondem o técnico e o administrativo;
 *    o nome de quem respondeu aparece. A família não vê.
 *  - Suporte Nexxiva: a conversa da clínica com a Nexxiva (texto e print).
 *    Quem responde primeiro é o assistente; "Falar com uma pessoa" abre um
 *    chamado para a equipe (atendida no Nexxiva Console), e a faixa mostra o
 *    número enquanto ele está aberto.
 * Só o responsável técnico e o administrativo. Com a tela aberta, confere
 * mensagens novas a cada 20 segundos.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';

import { Conversa, ItemDeConversa } from '@/componentes/chat/conversa';
import { Abas } from '@/componentes/ui/abas';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao, BotaoIcone } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  chamadoDaClinica,
  conversaComMembro,
  conversasDaEquipe,
  enviarPrint,
  escreverAoSuporte,
  linkDoPrint,
  pedirAtendimento,
  responderMembro,
  resumoDasMensagens,
  suporteDaClinica,
  type ChamadoDoSuporte,
  type ConversaDaEquipe,
  type MensagemDaEquipe,
  type MensagemDoSuporte,
} from '@/servidor/chats';
import { ComClinica } from '@/sessao/guarda';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp, fonte, quebra } from '@/tema/tokens';

type Aba = 'equipe' | 'suporte';

/**
 * Altura da área das mensagens para que a conversa inteira (faixa, mensagens,
 * caixa de escrever e o aviso de baixo) caiba na janela sem rolar a página:
 * a altura da janela menos o que fica em volta (barra de cima, título da
 * página, abas, título do cartão etc.). Só a lista de mensagens rola.
 */
const ALTURA_MINIMA = 220;
function useAlturaDaConversa(emVolta: number) {
  const { height } = useWindowDimensions();
  return Math.max(ALTURA_MINIMA, Math.round(height - emVolta));
}

const funcaoDo = (m: ConversaDaEquipe) => (m.profissional && m.cuidador ? 'Profissional e cuidador' : m.profissional ? 'Profissional' : 'Cuidador');

function ChatDaEquipe({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const { width } = useWindowDimensions();
  const estreito = width < quebra.tablet;
  const altura = useAlturaDaConversa(estreito ? 470 : 440);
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
        <EstadoVazio icone="pessoas" titulo="Ninguém na equipe ainda" texto="Quando a clínica tiver profissionais e cuidadores, as conversas com eles aparecem aqui." />
      </Cartao>
    );
  }
  const atual = lista.find((x) => x.membroId === membro) ?? null;

  const listaDeConversas = (
    <Cartao gap={esp[1]}>
      {lista.map((m) => (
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
      ))}
    </Cartao>
  );

  const conversa = atual ? (
    <Cartao
      titulo={`${atual.nome} · ${funcaoDo(atual)}`}
      acao={estreito ? <BotaoIcone icone="fechar" rotulo="Voltar para a lista" onPress={() => setMembro(null)} /> : null}
      gap={esp[2]}>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Conversa
        baloes={mensagens.map((m) => ({
          id: m.id,
          minha: m.daClinica,
          autor: m.daClinica ? `${m.autor ?? 'Clínica'} · ${clinica.nome}` : atual.nome,
          texto: m.texto,
          em: m.em,
        }))}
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
      <Texto suave pequeno>
        No app, a pessoa lê e responde em menu ⋮ → Chat com a clínica, e recebe um aviso no celular. A família não vê esta conversa.
      </Texto>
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

function PrintDaMensagem({ caminho }: { caminho: string }) {
  const c = useCores();
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void linkDoPrint(caminho).then((l) => vivo && setLink(l));
    return () => {
      vivo = false;
    };
  }, [caminho]);
  if (!link) return <Text style={{ fontFamily: fonte.texto, fontSize: 12, color: c.textoSuave }}>[print]</Text>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="Abrir o print" onPress={() => void Linking.openURL(link)}>
      <Image source={{ uri: link }} style={{ width: 220, height: 140, borderRadius: 8, marginTop: 4 }} resizeMode="cover" />
    </Pressable>
  );
}

function SuporteNexxiva({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const { sessao } = useSessao();
  const [mensagens, setMensagens] = useState<MensagemDoSuporte[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [print, setPrint] = useState<File | null>(null);
  const [chamado, setChamado] = useState<ChamadoDoSuporte | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const { width } = useWindowDimensions();
  const altura = useAlturaDaConversa(width < quebra.celular ? 540 : 480);
  const entrada = useRef<HTMLInputElement | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [m, k] = await Promise.all([suporteDaClinica(clinica.id), chamadoDaClinica(clinica.id).catch(() => null)]);
      setMensagens(m);
      setChamado(k);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [clinica.id]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
      const t = setInterval(() => void carregar(), 20_000);
      return () => clearInterval(t);
    }, [carregar])
  );

  async function chamarPessoa() {
    setPedindo(true);
    try {
      setChamado(await pedirAtendimento(clinica.id));
      await carregar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setPedindo(false);
    }
  }

  function escolherPrint() {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!entrada.current) {
      const i = document.createElement('input');
      i.type = 'file';
      i.accept = 'image/png,image/jpeg';
      i.onchange = () => setPrint(i.files?.[0] ?? null);
      entrada.current = i;
    }
    entrada.current.value = '';
    entrada.current.click();
  }

  if (!mensagens) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}</Cartao>;
  const eu = sessao?.user.id;
  return (
    <Cartao titulo="Suporte Nexxiva" gap={esp[2]}>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {chamado ? (
        <Faixa
          tom="sucesso"
          texto={
            chamado.status === 'em_atendimento'
              ? `Chamado #${chamado.numero}: uma pessoa da equipe Nexxiva está atendendo a clínica.`
              : `Chamado #${chamado.numero} aberto. Uma pessoa da equipe Nexxiva vai responder por aqui.`
          }
        />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
          <Texto suave pequeno>
            O assistente responde na hora. Se preferir, chame uma pessoa da equipe.
          </Texto>
          <Botao titulo="Falar com uma pessoa" variante="secundario" icone="pessoas" pequeno ocupado={pedindo} onPress={() => void chamarPessoa()} />
        </View>
      )}
      <Conversa
        baloes={mensagens.map((m) => ({
          id: m.id,
          minha: !m.deSuporte,
          autor: m.deSuporte ? (m.automatica ? 'Suporte Nexxiva · resposta automática' : `Suporte Nexxiva${m.autor ? ` (${m.autor})` : ''}`) : `${m.autor ?? 'Clínica'} · ${clinica.nome}`,
          texto: m.texto,
          em: m.em,
          suave: m.automatica,
          extra: m.foto ? <PrintDaMensagem caminho={m.foto} /> : undefined,
        }))}
        vazio="Escreva sua dúvida: a equipe Nexxiva responde aqui. O técnico e o administrativo da clínica veem a mesma conversa."
        altura={altura}
        podeEscrever={!!eu}
        placeholder="Escreva para o Suporte Nexxiva…"
        temAnexo={!!print}
        anexo={
          Platform.OS === 'web' ? (
            <BotaoIcone icone="enviar" rotulo={print ? `Print escolhido: ${print.name}` : 'Anexar um print'} onPress={escolherPrint} />
          ) : null
        }
        aoEnviar={async (texto) => {
          try {
            const foto = print ? await enviarPrint(clinica.id, print, print.type) : null;
            await escreverAoSuporte(clinica.id, texto, foto);
            setPrint(null);
            await carregar();
          } catch (e) {
            avisar(e instanceof Error ? e.message : String(e), 'erro');
            throw e;
          }
        }}
      />
      {print ? (
        <Faixa tom="info" texto={`Print anexado: ${print.name}. Ele vai junto com a próxima mensagem.`} />
      ) : null}
      <Texto suave pequeno>
        Conversa da clínica: o técnico e o administrativo veem e escrevem. Atendimento de segunda a sexta, das 9h às 18h.
      </Texto>
    </Cartao>
  );
}

function Mensagens({ clinica }: { clinica: MinhaClinica }) {
  const [aba, setAba] = useState<Aba>('equipe');
  const [resumo, setResumo] = useState<{ equipe: number; suporte: number } | null>(null);
  const gestao = clinica.tecnico || clinica.administrativo;

  // Ao trocar de aba, as não lidas daquela aba já foram lidas: atualiza o resumo.
  useEffect(() => {
    if (!gestao) return;
    void resumoDasMensagens(clinica.id).then(setResumo, () => undefined);
  }, [clinica.id, gestao, aba]);

  if (!gestao) {
    return (
      <Pagina titulo="Mensagens">
        <Cartao>
          <EstadoVazio icone="convite" titulo="Só para o técnico e o administrativo" texto="As mensagens da equipe e o Suporte Nexxiva da clínica ficam com o responsável técnico e o administrativo. Para falar com a clínica, use o app: menu ⋮ → Chat com a clínica." />
        </Cartao>
      </Pagina>
    );
  }
  const n = (x: number | undefined) => (x ? ` · ${x}` : '');
  return (
    <Pagina titulo="Mensagens" subtitulo="Conversas da equipe com a clínica e o Suporte Nexxiva.">
      <Abas<Aba>
        abas={[
          { rotulo: `Equipe${n(resumo?.equipe)}`, valor: 'equipe' },
          { rotulo: `Suporte Nexxiva${n(resumo?.suporte)}`, valor: 'suporte' },
        ]}
        valor={aba}
        aoEscolher={setAba}
      />
      {aba === 'equipe' ? <ChatDaEquipe clinica={clinica} /> : <SuporteNexxiva clinica={clinica} />}
    </Pagina>
  );
}

export default function TelaMensagens() {
  return <ComClinica>{(clinica) => <Mensagens clinica={clinica} />}</ComClinica>;
}
