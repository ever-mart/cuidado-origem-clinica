/**
 * aba-estoque.tsx — aba "Estoque de Medicamentos" do paciente: o mesmo Relatório de
 * Controle de Estoque do app. Em cima, os números (para comprar · em atenção · em dia)
 * e "Copiar lista de compras"; embaixo, os medicamentos em "Comprar agora" (vermelho),
 * "Atenção" (amarelo) e "Em dia" (verde), cada um com a barra, o traço do estoque
 * mínimo, o consumo por dia e quando acaba. Comprimidos em quantidade; ml e gramas
 * em % do frasco ou tubo (é o que o mínimo mede).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Texto } from '@/componentes/ui/texto';
import { CORES_DAS_BARRAS, listaDeCompras, textoDoFim, type BarraDoGrafico, type CorDaBarra } from '@/regras/relatorios/estoque';
import { estoqueDoPaciente, type EstoqueDoPaciente } from '@/servidor/estoque-paciente';
import { nomeDoPaciente, type Paciente } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp, fonte } from '@/tema/tokens';
import { t } from '@/textos';

const tx = t.relatorioEstoque;

function corDoTexto(cor: CorDaBarra, c: { atencao: string; sucesso: string }): string {
  return cor === 'vermelha' ? CORES_DAS_BARRAS.vermelha : cor === 'amarela' ? c.atencao : c.sucesso;
}

function Linha({ b, minimo, maximo, primeira }: { b: BarraDoGrafico; minimo: number; maximo: number; primeira: boolean }) {
  const c = useCores();
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / maximo) * 100))}%` as const;
  const destaque = b.cor !== 'verde';
  const corTexto = corDoTexto(b.cor, c);
  return (
    <View style={{ paddingVertical: esp[3], gap: 6, borderTopWidth: primeira ? 0 : 1, borderTopColor: c.borda }} accessibilityLabel={`${b.nome}: ${b.rotulo}. ${textoDoFim(b.acaba)}`}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: esp[2] }}>
        <Texto peso="forte" estilo={{ flex: 1 }}>
          {b.nome}
        </Texto>
        <Text style={{ fontFamily: fonte.textoForte, fontSize: 15, color: destaque ? corTexto : c.texto }}>{b.rotulo}</Text>
      </View>
      <View style={{ height: 12, borderRadius: 6, backgroundColor: c.superficie2 }}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(b.valor), minWidth: 6, borderRadius: 6, backgroundColor: CORES_DAS_BARRAS[b.cor] }} />
        <View style={{ position: 'absolute', top: -4, bottom: -4, left: pct(minimo), width: 2, marginLeft: -1, backgroundColor: c.texto }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: esp[2], flexWrap: 'wrap' }}>
        <Texto suave pequeno>
          {b.consumo}
        </Texto>
        <Text style={{ fontFamily: destaque ? fonte.textoForte : fonte.texto, fontSize: 13, color: destaque ? corTexto : c.textoSuave }}>{textoDoFim(b.acaba)}</Text>
      </View>
    </View>
  );
}

export function AbaEstoque({ p, aoAtualizar }: { p: Paciente; aoAtualizar?: (abaixo: number) => void }) {
  const avisar = useAvisos();
  const [dados, setDados] = useState<EstoqueDoPaciente | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      estoqueDoPaciente(p.contrato)
        .then((r) => {
          if (!vivo) return;
          setDados(r);
          setErro(null);
          aoAtualizar?.(r.contagem.vermelha);
        })
        .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
      return () => {
        vivo = false;
      };
    }, [p.contrato, aoAtualizar])
  );

  if (erro) return <Faixa tom="perigo" texto={erro} />;
  if (!dados) return <Esqueleto linhas={5} />;
  if (!dados.barras.length) {
    return (
      <Cartao>
        <EstadoVazio icone="remedio" titulo="Nenhum medicamento com controle de estoque" texto='O estoque aparece aqui quando o medicamento tem "Controlar estoque" ligado no cadastro (Plano de cuidados ou app).' />
      </Cartao>
    );
  }

  const copiar = async () => {
    const texto = listaDeCompras(nomeDoPaciente(p), dados.barras, new Date());
    if (!texto) return avisar(tx.nadaParaComprar);
    try {
      await navigator.clipboard.writeText(texto);
      avisar('Lista de compras copiada. Cole no WhatsApp ou no e-mail.');
    } catch {
      avisar('Não foi possível copiar a lista neste navegador.', 'erro');
    }
  };

  return (
    <View style={{ gap: esp[5] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
        <Indicador rotulo="Para comprar" valor={dados.contagem.vermelha} icone="alerta" tom={dados.contagem.vermelha ? 'perigo' : undefined} detalhe="no mínimo ou abaixo" />
        <Indicador rotulo="Em atenção" valor={dados.contagem.amarela} icone="relogio" tom={dados.contagem.amarela ? 'atencao' : undefined} detalhe="até 20% acima do mínimo" />
        <Indicador rotulo="Em dia" valor={dados.contagem.verde} icone="ok" tom="sucesso" detalhe="mais de 20% acima" />
      </View>
      <Cartao
        titulo="Estoque de cada medicamento"
        acao={dados.contagem.vermelha + dados.contagem.amarela ? <Botao titulo="Copiar lista de compras" variante="secundario" pequeno onPress={() => void copiar()} /> : undefined}>
        <Texto suave pequeno>
          {`${tx.explicacao.replace(' Toque numa barra para abrir o medicamento.', '')} ${tx.legendaCurta.minimo(dados.minimo)}. ${tx.previsaoAjuda}`}
        </Texto>
        {dados.grupos.map((g) => (
          <View key={g.cor} style={{ gap: esp[1] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], marginTop: esp[2] }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: CORES_DAS_BARRAS[g.cor] }} />
              <Texto peso="forte">{`${tx.grupos[g.cor]} (${g.barras.length})`}</Texto>
            </View>
            {g.barras.map((b, i) => (
              <Linha key={b.id} b={b} minimo={dados.minimo} maximo={dados.maximo} primeira={i === 0} />
            ))}
          </View>
        ))}
      </Cartao>
    </View>
  );
}
