/**
 * configuracoes.tsx — preferências deste navegador (paleta de cores e
 * aparência, como no app Cuidado em Dia) e informações do painel. A troca de
 * clínica aparece para quem faz parte de mais de uma.
 */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Pressable, View, type PressableStateCallbackType } from 'react-native';

import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { EM_DESENVOLVIMENTO } from '@/servidor/cliente';
import { useSessao } from '@/sessao/sessao';
import { useTema, type PreferenciaDeTema } from '@/tema/tema';
import { esp, ORDEM_DAS_PALETAS, PALETAS, raio, type NomeDaPaleta } from '@/tema/tokens';

type Estado = PressableStateCallbackType & { hovered?: boolean };

/** Uma paleta para escolher: nome, descrição e uma amostra das cores (no modo atual). */
function OpcaoDePaleta({ nome, escolhida, aoEscolher }: { nome: NomeDaPaleta; escolhida: boolean; aoEscolher: () => void }) {
  const { cores: c, escuro } = useTema();
  const p = PALETAS[nome];
  const amostra = escuro ? p.escuro : p.claro;
  return (
    <Pressable
      role="radio"
      aria-checked={escolhida}
      accessibilityLabel={`Paleta ${p.titulo}`}
      onPress={aoEscolher}
      style={(s: Estado) => ({
        flex: 1,
        minWidth: 190,
        borderRadius: raio.g,
        borderWidth: escolhida ? 2 : 1,
        borderColor: escolhida ? c.destaque : s.hovered ? c.textoSuave : c.borda,
        padding: escolhida ? esp[3] - 1 : esp[3],
        gap: esp[2],
        backgroundColor: c.superficie,
      })}>
      {/* Miniatura: menu lateral + fundo + botão + etiquetas de situação */}
      <View style={{ flexDirection: 'row', height: 64, borderRadius: raio.m, overflow: 'hidden', borderWidth: 1, borderColor: amostra.borda }}>
        <View style={{ width: 22, backgroundColor: amostra.lateral }} />
        <View style={{ flex: 1, backgroundColor: amostra.fundo, padding: 8, gap: 6, justifyContent: 'center' }}>
          <View style={{ height: 10, width: 56, borderRadius: 4, backgroundColor: amostra.destaque }} />
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {[amostra.sucesso, amostra.atencao, amostra.perigo].map((cor) => (
              <View key={cor} style={{ height: 8, width: 18, borderRadius: 4, backgroundColor: cor }} />
            ))}
          </View>
          <View style={{ height: 6, width: '80%', borderRadius: 3, backgroundColor: amostra.texto, opacity: 0.6 }} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
        <Texto peso="forte" estilo={{ flex: 1 }}>
          {p.titulo}
        </Texto>
        {escolhida ? <Icone nome="ok" cor={c.destaque} /> : null}
      </View>
      <Texto suave pequeno>
        {p.descricao}
      </Texto>
    </Pressable>
  );
}

export default function TelaDeConfiguracoes() {
  const { preferencia, escolher, paleta, escolherPaleta } = useTema();
  const { clinicas, clinica, escolherClinica } = useSessao();
  return (
    <Pagina titulo="Configurações" subtitulo="Preferências deste navegador." estreita>
      <Cartao titulo="Aparência">
        <View style={{ gap: esp[2] }}>
          <Texto peso="forte">Paleta de cores</Texto>
          <View role="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3] }}>
            {ORDEM_DAS_PALETAS.map((nome) => (
              <OpcaoDePaleta key={nome} nome={nome} escolhida={paleta === nome} aoEscolher={() => escolherPaleta(nome)} />
            ))}
          </View>
        </View>
        <View style={{ gap: esp[2] }}>
          <Texto peso="forte">Claro ou escuro</Texto>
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
            &quot;Seguir o sistema&quot; acompanha o modo claro ou escuro do computador. Cada paleta tem versão clara e escura. As escolhas ficam salvas neste
            navegador.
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
