/**
 * limpar-conversa.tsx — botão "Limpar conversa" das telas de Mensagens, com a
 * opção de guardar antes a conversa em PDF.
 *
 * Limpar não apaga nada no banco: a conversa some só no painel da clínica
 * (para o técnico e o administrativo), até a última mensagem que estava na
 * tela. O profissional ou cuidador continua vendo no app, e a equipe Nexxiva
 * continua vendo no Console (migração 20270201120000 do Cuidado em Dia).
 */
import { useState } from 'react';

import { htmlDaConversa, type MensagemParaPdf } from '@/componentes/chat/pdf-da-conversa';
import { imprimirRelatorio } from '@/componentes/paciente/relatorio/pdf';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto } from '@/componentes/ui/texto';
import { logoParaRelatorio } from '@/servidor/marca-clinica';

export function LimparConversa(props: {
  /** Título do PDF e da gaveta (ex.: "Conversa com João Silva"). */
  titulo: string;
  /** Quem continua vendo a conversa depois de limpar (texto da explicação). */
  quemContinuaVendo: string;
  clinica: { id: string; nome: string };
  mensagens: readonly MensagemParaPdf[];
  /** Limpa até `ate` (a hora da última mensagem da tela). */
  aoLimpar: (ate: string) => Promise<void>;
}) {
  const avisar = useAvisos();
  const [aberta, setAberta] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [exportou, setExportou] = useState(false);
  const [limpando, setLimpando] = useState(false);
  const ultima = props.mensagens[props.mensagens.length - 1]?.em;

  function fechar() {
    setAberta(false);
    setExportou(false);
  }

  async function exportar() {
    setExportando(true);
    try {
      const logo = await logoParaRelatorio(props.clinica.id);
      imprimirRelatorio(htmlDaConversa({ titulo: props.titulo, clinica: props.clinica.nome, logo, mensagens: props.mensagens, geradoEm: new Date() }));
      setExportou(true);
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setExportando(false);
    }
  }

  async function limpar() {
    if (!ultima) return;
    setLimpando(true);
    try {
      await props.aoLimpar(ultima);
      avisar('Conversa limpa.');
      fechar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setLimpando(false);
    }
  }

  return (
    <>
      <Botao titulo="Limpar conversa" variante="discreto" icone="lixeira" pequeno desabilitado={!ultima} onPress={() => setAberta(true)} />
      <Gaveta
        aberta={aberta}
        titulo="Limpar conversa"
        subtitulo={props.titulo}
        aoFechar={fechar}
        rodape={
          <>
            <Botao titulo="Cancelar" variante="discreto" onPress={fechar} />
            <Botao titulo="Limpar" variante="perigo" icone="lixeira" ocupado={limpando} onPress={() => void limpar()} />
          </>
        }>
        <Texto>
          As {props.mensagens.length === 1 ? 'mensagem' : `${props.mensagens.length} mensagens`} desta conversa vão sumir aqui no painel, para o técnico e o administrativo da
          clínica. {props.quemContinuaVendo}
        </Texto>
        <Texto suave>Se quiser guardar, exporte antes para PDF. Na janela que abrir, escolha &quot;Salvar como PDF&quot;.</Texto>
        <Botao titulo="Exportar para PDF" variante="secundario" icone="arquivo" ocupado={exportando} onPress={() => void exportar()} />
        {exportou ? <Faixa tom="sucesso" texto="PDF aberto para salvar. Depois de salvar, é só limpar." /> : null}
      </Gaveta>
    </>
  );
}
