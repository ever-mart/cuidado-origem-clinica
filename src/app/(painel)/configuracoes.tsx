/**
 * configuracoes.tsx — preferências deste navegador (tema) e informações do
 * painel. A troca de clínica aparece para quem faz parte de mais de uma.
 */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Filtros } from '@/componentes/ui/filtros';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { EM_DESENVOLVIMENTO } from '@/servidor/cliente';
import { useSessao } from '@/sessao/sessao';
import { useTema, type PreferenciaDeTema } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export default function TelaDeConfiguracoes() {
  const { preferencia, escolher } = useTema();
  const { clinicas, clinica, escolherClinica } = useSessao();
  return (
    <Pagina titulo="Configurações" subtitulo="Preferências deste navegador." estreita>
      <Cartao titulo="Aparência">
        <View style={{ gap: esp[2] }}>
          <Texto peso="forte">Tema</Texto>
          <Filtros<PreferenciaDeTema>
            opcoes={[
              { rotulo: 'Seguir o sistema', valor: 'sistema' },
              { rotulo: 'Claro', valor: 'claro' },
              { rotulo: 'Escuro', valor: 'escuro' },
            ]}
            valor={preferencia}
            aoEscolher={escolher}
          />
          <Texto suave pequeno>
            &quot;Seguir o sistema&quot; acompanha o modo claro ou escuro do computador. A escolha fica salva neste navegador.
          </Texto>
        </View>
      </Cartao>

      {clinicas && clinicas.length > 1 ? (
        <Cartao titulo="Clínica">
          <Texto>Você está em: {clinica?.nome ?? 'nenhuma clínica escolhida'}.</Texto>
          <Botao
            titulo="Trocar de clínica"
            variante="secundario"
            onPress={() => {
              escolherClinica(null);
              router.navigate('/');
            }}
          />
        </Cartao>
      ) : null}

      <Cartao titulo="Sobre">
        <Texto>Cuidado Origem · Clínica, versão {Constants.expoConfig?.version ?? '—'}</Texto>
        <Texto suave>Servidor: {EM_DESENVOLVIMENTO ? 'Desenvolvimento (dados de teste)' : 'Produção'}</Texto>
        <Texto suave>Nexxiva Soluções em Tecnologia Ltda. · Suporte: contato@nexxiva.com.br</Texto>
      </Cartao>
    </Pagina>
  );
}
