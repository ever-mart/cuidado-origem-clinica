/**
 * configuracoes.tsx — preferências deste navegador (paleta de cores e
 * aparência, como no app Cuidado em Dia) e informações do painel. A troca de
 * clínica aparece para quem faz parte de mais de uma.
 */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, View, type PressableStateCallbackType } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { EM_DESENVOLVIMENTO } from '@/servidor/cliente';
import {
  enviarImagemDaMarca,
  marcaDaClinica,
  NOMES_DA_IMAGEM,
  tirarImagemDaMarca,
  type MarcaDaClinica,
  type TipoDeImagem,
} from '@/servidor/marca-clinica';
import { useSessao } from '@/sessao/sessao';
import { useCores, useTema, type PreferenciaDeTema } from '@/tema/tema';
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

/** Abre o seletor de imagens do navegador (o painel é só web). */
function escolherImagem(): Promise<File | null> {
  return new Promise((resolver) => {
    if (typeof document === 'undefined') {
      resolver(null);
      return;
    }
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.accept = 'image/png,image/jpeg';
    campo.onchange = () => resolver(campo.files?.[0] ?? null);
    campo.click();
  });
}

const DICAS: Record<TipoDeImagem, string> = {
  logo: 'PNG (de preferência com fundo transparente) ou JPG, até 1 MB. Quadrado ou horizontal; aparece com até 56 pixels de altura.',
  nome: 'PNG (de preferência com fundo transparente) ou JPG, até 1 MB. Horizontal (por exemplo 800 × 200); aparece com até 56 pixels de altura.',
};

/** Uma das duas imagens: prévia, enviar/trocar e tirar. */
function ImagemDaMarca({
  org,
  tipo,
  imagem,
  aoMudar,
}: {
  org: string;
  tipo: TipoDeImagem;
  imagem: string | null | undefined;
  aoMudar: () => Promise<void>;
}) {
  const c = useCores();
  const avisar = useAvisos();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { titulo, onde } = NOMES_DA_IMAGEM[tipo];

  async function fazer(acao: () => Promise<void>, aviso: string) {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
      await aoMudar();
      avisar(aviso);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const enviar = async () => {
    const arquivo = await escolherImagem();
    if (arquivo) await fazer(() => enviarImagemDaMarca(org, tipo, arquivo), `${titulo} salvo.`);
  };

  return (
    <View style={{ flex: 1, minWidth: 240, gap: esp[2] }}>
      <Texto peso="forte">{titulo}</Texto>
      <Texto suave pequeno>
        {onde}
      </Texto>
      <View
        style={{
          height: 96,
          borderRadius: raio.m,
          borderWidth: 1,
          borderColor: c.borda,
          borderStyle: imagem ? 'solid' : 'dashed',
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
          padding: esp[2],
        }}>
        {imagem === undefined ? (
          <Texto suave pequeno>
            Carregando…
          </Texto>
        ) : imagem ? (
          <Image source={{ uri: imagem }} resizeMode="contain" style={{ width: '100%', height: '100%' }} accessibilityLabel={titulo} />
        ) : (
          <Texto suave pequeno>
            {tipo === 'logo' ? 'Sem logotipo: o relatório usa o ícone do Cuidado em Dia.' : 'Sem imagem: o lado direito fica vazio.'}
          </Texto>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
        <Botao titulo={imagem ? 'Trocar imagem' : 'Enviar imagem'} icone="arquivo" variante="secundario" pequeno ocupado={ocupado} desabilitado={imagem === undefined} onPress={() => void enviar()} />
        {imagem ? (
          <Botao titulo="Tirar" variante="discreto" pequeno desabilitado={ocupado} onPress={() => void fazer(() => tirarImagemDaMarca(org, tipo), `${titulo} retirado.`)} />
        ) : null}
      </View>
      <Texto suave pequeno>
        {DICAS[tipo]}
      </Texto>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </View>
  );
}

/** Logotipo e imagem com o nome da clínica nos relatórios (RT e ADM). */
function MarcaNosRelatorios({ org }: { org: string }) {
  const [marca, setMarca] = useState<MarcaDaClinica | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback(async () => {
    try {
      setMarca(await marcaDaClinica(org));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [org]);
  useEffect(() => {
    let vivo = true;
    marcaDaClinica(org)
      .then((m) => vivo && setMarca(m))
      .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [org]);

  return (
    <Cartao titulo="Marca nos relatórios">
      <Texto suave>
        As imagens da clínica aparecem no alto dos relatórios em PDF emitidos pelo painel. No rodapé continua o logotipo do Cuidado em Dia.
      </Texto>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
        {(['logo', 'nome'] as const).map((tipo) => (
          <ImagemDaMarca key={tipo} org={org} tipo={tipo} imagem={marca ? marca[tipo] : erro ? null : undefined} aoMudar={carregar} />
        ))}
      </View>
    </Cartao>
  );
}

export default function TelaDeConfiguracoes() {
  const { preferencia, escolher, paleta, escolherPaleta } = useTema();
  const { clinicas, clinica, escolherClinica } = useSessao();
  return (
    <Pagina titulo="Configurações" subtitulo="Preferências deste navegador e da clínica." estreita>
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

      {clinica && (clinica.tecnico || clinica.administrativo) ? <MarcaNosRelatorios key={clinica.id} org={clinica.id} /> : null}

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
