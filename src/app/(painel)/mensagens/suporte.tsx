/**
 * mensagens/suporte.tsx — Mensagens › Suporte Nexxiva (tela C3).
 *
 * A conversa da clínica com a Nexxiva (texto e print). Quem responde primeiro
 * é o assistente; "Falar com uma pessoa" abre um chamado para a equipe
 * (atendida no Nexxiva Console), e a faixa mostra o número enquanto ele está
 * aberto. O responsável técnico, o administrativo e os profissionais (desde
 * 19/12/2026) veem a mesma conversa; limpar é só do técnico e do
 * administrativo. Com a tela aberta,
 * confere mensagens novas a cada 20 segundos.
 *
 * 19/12/2026: antes era uma aba da tela Mensagens; agora é um subitem do menu.
 * A conversa ocupa a altura da janela (só a lista de mensagens rola).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';

import { Conversa, useAlturaDaConversa } from '@/componentes/chat/conversa';
import { LimparConversa } from '@/componentes/chat/limpar-conversa';
import { ehDaGestao, SoGestao } from '@/componentes/chat/so-gestao';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao, BotaoIcone } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  chamadoDaClinica,
  enviarPrint,
  escreverAoSuporte,
  limparSuporteDaClinica,
  linkDoPrint,
  pedirAtendimento,
  suporteDaClinica,
  type ChamadoDoSuporte,
  type MensagemDoSuporte,
} from '@/servidor/chats';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp, fonte, quebra } from '@/tema/tokens';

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
  const { width } = useWindowDimensions();
  // Barra de cima, título e subtítulo da página, margens, a faixa do chamado e a caixa de escrever.
  const altura = useAlturaDaConversa(width < quebra.celular ? 420 : 360);
  const [mensagens, setMensagens] = useState<MensagemDoSuporte[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [print, setPrint] = useState<File | null>(null);
  const [chamado, setChamado] = useState<ChamadoDoSuporte | null>(null);
  const [pedindo, setPedindo] = useState(false);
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
  const baloes = mensagens.map((m) => ({
    id: m.id,
    minha: !m.deSuporte,
    autor: m.deSuporte ? (m.automatica ? 'Suporte Nexxiva · resposta automática' : `Suporte Nexxiva${m.autor ? ` (${m.autor})` : ''}`) : `${m.autor ?? 'Clínica'} · ${clinica.nome}`,
    texto: m.texto,
    em: m.em,
    suave: m.automatica,
    nota: m.foto ? '[print anexado]' : undefined,
  }));
  return (
    <Cartao gap={esp[2]}>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
        <View style={{ flex: 1, minWidth: 0 }}>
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
        </View>
        {ehDaGestao(clinica) ? (
          <LimparConversa
            titulo="Conversa com o Suporte Nexxiva"
            quemContinuaVendo="A equipe Nexxiva continua com o histórico do atendimento."
            clinica={{ id: clinica.id, nome: clinica.nome }}
            mensagens={baloes}
            aoLimpar={async (ate) => {
              await limparSuporteDaClinica(clinica.id, ate);
              await carregar();
            }}
          />
        ) : null}
      </View>
      <Conversa
        baloes={baloes.map((b, i) => ({ ...b, extra: mensagens[i].foto ? <PrintDaMensagem caminho={mensagens[i].foto} /> : undefined }))}
        vazio="Escreva sua dúvida: a equipe Nexxiva responde aqui. O técnico, o administrativo e os profissionais da clínica veem a mesma conversa."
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
      {print ? <Faixa tom="info" texto={`Print anexado: ${print.name}. Ele vai junto com a próxima mensagem.`} /> : null}
    </Cartao>
  );
}

export default function TelaSuporteNexxiva() {
  return (
    <SoGestao suporte>
      {(clinica) => (
        <Pagina
          titulo="Suporte Nexxiva"
          subtitulo="Conversa da clínica: o técnico, o administrativo e os coordenadores de cuidados veem e escrevem. Atendimento de segunda a sexta, das 9h às 18h.">
          <SuporteNexxiva clinica={clinica} />
        </Pagina>
      )}
    </SoGestao>
  );
}
