/**
 * convites-recebidos.tsx — convites de clínica para o CPF de quem está no
 * painel. Aceitar = entrar na clínica com as funções do convite.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Aviso, Botao, Cartao, Texto } from '@/componentes/basicos';
import { useCores } from '@/componentes/tema';
import { meusConvites, NOMES_FUNCAO, responderConvite, type MeuConvite } from '@/servidor/clinica';

export function ConvitesRecebidos({ aoResponder }: { aoResponder: () => Promise<void> }) {
  const c = useCores();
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

  async function responder(id: string, aceito: boolean) {
    setOcupado(id);
    setErro(null);
    try {
      await responderConvite(id, aceito);
      await carregar();
      await aoResponder();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(null);
    }
  }

  if (erro) return <Aviso tipo="erro" texto={erro} />;
  if (convites === null) return <Texto suave>Procurando convites…</Texto>;
  if (convites.length === 0) return <Texto suave>Nenhum convite em aberto para o seu CPF.</Texto>;
  return (
    <>
      {convites.map((v) => (
        <Cartao key={v.id}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.texto }}>{v.clinica}</Text>
          <Texto>
            Convite para: {v.funcoes.map((f) => NOMES_FUNCAO[f] ?? f).join(' e ')}
            {v.vinculoTrabalho ? ` (${v.vinculoTrabalho.toUpperCase()})` : ''}
          </Texto>
          <Texto suave>Vale até {new Date(v.expiraEm).toLocaleDateString('pt-BR')}.</Texto>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Botao titulo="Aceitar" ocupado={ocupado === v.id} onPress={() => void responder(v.id, true)} />
            </View>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Botao titulo="Recusar" secundario onPress={() => void responder(v.id, false)} />
            </View>
          </View>
        </Cartao>
      ))}
    </>
  );
}

