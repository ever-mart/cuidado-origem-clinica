/**
 * convites-recebidos.tsx — convites de clínica para o CPF de quem está no
 * painel. Aceitar = entrar na clínica com as funções do convite.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { meusConvites, NOMES_FUNCAO, responderConvite, type MeuConvite } from '@/servidor/clinica';
import { esp } from '@/tema/tokens';

export function ConvitesRecebidos({ aoResponder }: { aoResponder: () => Promise<void> }) {
  const avisar = useAvisos();
  const [convites, setConvites] = useState<MeuConvite[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setConvites(await meusConvites());
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  async function responder(v: MeuConvite, aceito: boolean) {
    setOcupado(v.id);
    try {
      await responderConvite(v.id, aceito);
      avisar(aceito ? `Você agora faz parte de ${v.clinica}.` : 'Convite recusado.');
      await carregar();
      await aoResponder();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setOcupado(null);
    }
  }

  if (erro) return <Faixa tom="perigo" texto={erro} />;
  if (convites === null) {
    return (
      <Cartao>
        <Esqueleto linhas={3} />
      </Cartao>
    );
  }
  if (convites.length === 0) {
    return (
      <Cartao>
        <EstadoVazio
          icone="convite"
          titulo="Nenhum convite em aberto"
          texto="Para iniciar o uso do sistema, você precisa receber um convite: da Nexxiva (responsável técnico e administrativo) ou da clínica (profissionais de saúde). Quando o convite chegar, ele aparece aqui."
        />
      </Cartao>
    );
  }
  return (
    <View style={{ gap: esp[3] }}>
      {convites.map((v) => (
        <Cartao key={v.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
            <Avatar nome={v.clinica} tamanho={44} />
            <View style={{ flex: 1, minWidth: 200, gap: esp[1] }}>
              <Titulo nivel={2}>{v.clinica}</Titulo>
              <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
                {v.funcoes.map((f) => (
                  <Etiqueta key={f} texto={NOMES_FUNCAO[f] ?? f} tom="info" icone={null} />
                ))}
                {v.vinculoTrabalho ? <Etiqueta texto={v.vinculoTrabalho.toUpperCase()} tom="neutra" icone={null} /> : null}
              </View>
              <Texto suave pequeno>
                Vale até {new Date(v.expiraEm).toLocaleDateString('pt-BR')}
              </Texto>
            </View>
            <View style={{ flexDirection: 'row', gap: esp[2] }}>
              <Botao titulo="Recusar" variante="secundario" onPress={() => void responder(v, false)} desabilitado={ocupado !== null} />
              <Botao titulo="Aceitar" icone="ok" onPress={() => void responder(v, true)} ocupado={ocupado === v.id} desabilitado={ocupado !== null && ocupado !== v.id} />
            </View>
          </View>
        </Cartao>
      ))}
    </View>
  );
}
