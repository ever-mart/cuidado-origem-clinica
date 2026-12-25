/**
 * conversa.tsx — a conversa dos chats do painel: balões (as minhas à direita),
 * nome de quem escreveu, hora e a caixa de escrever (Enter envia; Shift+Enter
 * quebra a linha). Usada no Chat do paciente, no chat da equipe e no Suporte.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { Botao } from '@/componentes/ui/botao';
import { caixaDeDigitacao } from '@/componentes/ui/campo';
import { Texto } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp, fonte, raio, tamanho } from '@/tema/tokens';

export type Balao = { id: string; minha: boolean; autor: string; texto: string; em: string; extra?: ReactNode; suave?: boolean };

const quando = (iso: string) => {
  const d = new Date(iso);
  const hoje = new Date();
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === hoje.toDateString() ? hora : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`;
};

/**
 * Altura da área das mensagens para que a conversa inteira (mensagens e caixa
 * de escrever) caiba na janela sem rolar a página: a altura da janela menos o
 * que fica em volta (`emVolta`: barra de cima, título da página, cartão etc.).
 * Só a lista de mensagens rola.
 */
export function useAlturaDaConversa(emVolta: number, minima = 220) {
  const { height } = useWindowDimensions();
  return Math.max(minima, Math.round(height - emVolta));
}

export function Conversa(props: {
  baloes: Balao[];
  vazio: string;
  podeEscrever: boolean;
  motivoSemEscrever?: string;
  placeholder: string;
  aoEnviar: (texto: string) => Promise<void>;
  /** Ex.: o botão de anexar um print. */
  anexo?: ReactNode;
  /** Permite enviar sem texto (ex.: só o print). */
  temAnexo?: boolean;
  altura?: number;
}) {
  const c = useCores();
  const rolagem = useRef<ScrollViewInstance>(null);
  const [texto, setTexto] = useState('');
  const [foco, setFoco] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const ultima = props.baloes[props.baloes.length - 1]?.id;

  useEffect(() => {
    const t = setTimeout(() => rolagem.current?.scrollToEnd({ animated: false }), 50);
    return () => clearTimeout(t);
  }, [ultima]);

  const podeEnviar = props.podeEscrever && !enviando && (texto.trim().length > 0 || !!props.temAnexo);
  async function enviar() {
    if (!podeEnviar) return;
    setEnviando(true);
    try {
      await props.aoEnviar(texto.trim());
      setTexto('');
    } catch {
      // quem chamou já avisou o erro; o texto fica para tentar de novo
    } finally {
      setEnviando(false);
    }
  }

  return (
    <View style={{ gap: esp[3] }}>
      <ScrollView ref={rolagem} style={{ height: props.altura ?? 460 }} contentContainerStyle={{ gap: esp[2], paddingVertical: esp[2] }}>
        {props.baloes.length === 0 ? (
          <Texto suave estilo={{ textAlign: 'center', marginTop: esp[6] }}>
            {props.vazio}
          </Texto>
        ) : null}
        {props.baloes.map((b) => (
          <View key={b.id} style={{ alignItems: b.minha ? 'flex-end' : 'flex-start' }}>
            <View
              style={{
                maxWidth: '78%',
                backgroundColor: b.minha ? c.destaqueSuave : c.superficie2,
                borderRadius: raio.g,
                paddingHorizontal: esp[3],
                paddingVertical: esp[2],
                gap: 2,
                opacity: b.suave ? 0.85 : 1,
              }}>
              <Text style={{ fontFamily: fonte.textoForte, fontSize: 12, color: b.minha ? c.destaque : c.textoSuave }}>
                {b.autor} · {quando(b.em)}
              </Text>
              {b.texto ? <Text style={{ fontFamily: fonte.texto, fontSize: tamanho.texto, color: c.texto }}>{b.texto}</Text> : null}
              {b.extra}
            </View>
          </View>
        ))}
      </ScrollView>
      {props.podeEscrever ? (
        <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'flex-end' }}>
          {props.anexo}
          <View style={{ flex: 1, ...caixaDeDigitacao(c, { foco }), paddingHorizontal: esp[3] }}>
            <TextInput
              value={texto}
              onChangeText={setTexto}
              placeholder={props.placeholder}
              accessibilityLabel={props.placeholder}
              placeholderTextColor={c.textoSuave}
              multiline
              onFocus={() => setFoco(true)}
              onBlur={() => setFoco(false)}
              maxLength={2000}
              onKeyPress={(e) => {
                const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; preventDefault?: () => void };
                if (ev.key === 'Enter' && !ev.shiftKey) {
                  (e as unknown as { preventDefault: () => void }).preventDefault?.();
                  void enviar();
                }
              }}
              style={{ minHeight: 42, maxHeight: 120, paddingVertical: 10, fontFamily: fonte.texto, fontSize: tamanho.texto, color: c.texto, outlineStyle: 'none' } as object}
            />
          </View>
          <Botao titulo="Enviar" icone="mandar" ocupado={enviando} desabilitado={!podeEnviar} onPress={() => void enviar()} />
        </View>
      ) : props.motivoSemEscrever ? (
        <Texto suave pequeno>
          {props.motivoSemEscrever}
        </Texto>
      ) : null}
    </View>
  );
}

/** Lista lateral de conversas (chat da equipe). */
export function ItemDeConversa(props: { nome: string; detalhe: string | null; naoLidas: number; ativo: boolean; aoEscolher: () => void; avatar: ReactNode }) {
  const c = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.ativo }}
      onPress={props.aoEscolher}
      style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], padding: esp[2], borderRadius: raio.m, backgroundColor: props.ativo ? c.destaqueSuave : 'transparent' }}>
      {props.avatar}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto peso="forte" linhas={1}>
          {props.nome}
        </Texto>
        {props.detalhe ? (
          <Texto suave pequeno linhas={1}>
            {props.detalhe}
          </Texto>
        ) : null}
      </View>
      {props.naoLidas > 0 ? (
        <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.destaque, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
          <Text style={{ color: c.destaqueTexto, fontFamily: fonte.textoForte, fontSize: 11 }}>{props.naoLidas}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
