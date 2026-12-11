/**
 * aba-chat.tsx — página do paciente → Chat (chats das clínicas, tela C1).
 *
 * O MESMO Chat do app: o que a clínica escreve aqui aparece no celular da
 * equipe e da família, com o nome de quem escreveu e o da clínica. Leem e
 * escrevem o responsável técnico e a equipe do paciente; o administrativo não
 * vê. Os avisos automáticos (plantão, ocorrência) continuam na tela Avisos do
 * app. Com a aba aberta, confere mensagens novas a cada 20 segundos.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { Conversa } from '@/componentes/chat/conversa';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Texto } from '@/componentes/ui/texto';
import { chatDoPaciente, escreverNoChatDoPaciente, type ChatDoPaciente } from '@/servidor/chats';
import { useSessao } from '@/sessao/sessao';

const PAPEL: Record<string, string> = { familiar: 'Familiar', cuidador: 'Cuidador', responsavel: 'Responsável', clinica: '' };

export function AbaChat({ contrato }: { contrato: string }) {
  const avisar = useAvisos();
  const { sessao } = useSessao();
  const eu = sessao?.user.id ?? '';
  const [chat, setChat] = useState<ChatDoPaciente | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setChat(await chatDoPaciente(contrato));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [contrato]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
      const t = setInterval(() => void carregar(), 20_000);
      return () => clearInterval(t);
    }, [carregar])
  );

  if (!chat) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}</Cartao>;

  return (
    <Cartao titulo="Chat" gap={0}>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Conversa
        baloes={chat.mensagens.map((m) => {
          const papel = m.papel === 'clinica' ? chat.clinica : (PAPEL[m.papel] ?? '');
          return {
            id: m.id,
            minha: m.autorId === eu,
            autor: m.autorId === eu ? `Você${chat.clinica ? ` (${chat.clinica})` : ''}` : papel ? `${m.autor} · ${papel}` : m.autor,
            texto: m.sobre ? `${m.texto}\n— sobre: ${m.sobre}` : m.texto,
            em: m.em,
          };
        })}
        vazio="Nenhuma mensagem ainda. O que você escrever aqui aparece no app da equipe e da família."
        podeEscrever={chat.podeEscrever}
        motivoSemEscrever="O contrato terminou: o Chat fica só para leitura."
        placeholder="Escreva uma mensagem para a equipe e a família…"
        aoEnviar={async (texto) => {
          try {
            await escreverNoChatDoPaciente(contrato, texto);
            await carregar();
          } catch (e) {
            avisar(e instanceof Error ? e.message : String(e), 'erro');
            throw e;
          }
        }}
      />
      <Texto suave pequeno>
        Quem vê: a família, os cuidadores e os profissionais do paciente, no app; o técnico e a equipe, no painel. O administrativo não vê.
      </Texto>
    </Cartao>
  );
}
