/**
 * configuracoes.tsx — preferências deste navegador (paleta de cores e
 * aparência, como no app Cuidado em Dia), o roteiro da visita de supervisão
 * (recolhido por padrão) e informações do painel. A troca de
 * clínica aparece para quem faz parte de mais de uma.
 */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, View, type PressableStateCallbackType } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { RoteiroDaVisitaNasConfiguracoes } from '@/componentes/visitas/roteiro-da-clinica';
import { EM_DESENVOLVIMENTO } from '@/servidor/cliente';
import { enviarLogo, logoDaClinica, tirarLogo, type LogoDaClinica } from '@/servidor/marca-clinica';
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

/** Logotipo da clínica nos relatórios em PDF (RT e ADM): prévia, enviar/trocar e tirar. */
function LogoNosRelatorios({ org }: { org: string }) {
  const c = useCores();
  const avisar = useAvisos();
  // undefined = carregando; null = sem logotipo.
  const [logo, setLogo] = useState<LogoDaClinica | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    logoDaClinica(org)
      .then((l) => vivo && setLogo(l))
      .catch((e) => {
        if (!vivo) return;
        setLogo(null);
        setErro(e instanceof Error ? e.message : String(e));
      });
    return () => {
      vivo = false;
    };
  }, [org]);

  async function fazer(acao: () => Promise<void>, aviso: string) {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
      setLogo(await logoDaClinica(org));
      avisar(aviso);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const enviar = async () => {
    const arquivo = await escolherImagem();
    if (arquivo) await fazer(() => enviarLogo(org, arquivo), 'Logotipo salvo.');
  };

  return (
    <Cartao titulo="Logotipo nos relatórios">
      <Texto suave>
        O logotipo da clínica aparece no alto, à esquerda, dos relatórios em PDF, ao lado do título e do nome da clínica. No rodapé continua o logotipo do Cuidado em
        Dia.
      </Texto>
      <View
        style={{
          height: 96,
          maxWidth: 320,
          borderRadius: raio.m,
          borderWidth: 1,
          borderColor: c.borda,
          borderStyle: logo ? 'solid' : 'dashed',
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
          padding: esp[2],
        }}>
        {logo === undefined ? (
          <Texto suave pequeno>
            Carregando…
          </Texto>
        ) : logo ? (
          <Image source={{ uri: logo }} resizeMode="contain" style={{ width: '100%', height: '100%' }} accessibilityLabel="Logotipo da clínica" />
        ) : (
          <Texto suave pequeno>
            Sem logotipo: o relatório usa o ícone do Cuidado em Dia.
          </Texto>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
        <Botao titulo={logo ? 'Trocar logotipo' : 'Enviar logotipo'} icone="arquivo" variante="secundario" pequeno ocupado={ocupado} desabilitado={logo === undefined} onPress={() => void enviar()} />
        {logo ? <Botao titulo="Tirar" variante="discreto" pequeno desabilitado={ocupado} onPress={() => void fazer(() => tirarLogo(org), 'Logotipo retirado.')} /> : null}
      </View>
      <Texto suave pequeno>
        PNG (de preferência com fundo transparente) ou JPG, até 1 MB. Quadrado ou horizontal; aparece com até 56 pixels de altura.
      </Texto>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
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

      {clinica && (clinica.tecnico || clinica.administrativo) ? <LogoNosRelatorios key={clinica.id} org={clinica.id} /> : null}

      {/* Visita de supervisão (29/12/2026): recolhido por padrão; só o responsável técnico muda. */}
      {clinica && (clinica.tecnico || clinica.administrativo || clinica.profissional) ? <RoteiroDaVisitaNasConfiguracoes key={`roteiro-${clinica.id}`} org={clinica.id} /> : null}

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
