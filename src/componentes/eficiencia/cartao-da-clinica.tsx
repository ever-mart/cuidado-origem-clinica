/**
 * cartao-da-clinica.tsx — card "Eficiência da clínica" do Início (técnico,
 * administrativo e profissional): a nota da clínica nos últimos 30 dias
 * (média dos cuidadores ponderada pelos plantões feitos nela), sem dado clínico.
 * Para quem vê o relatório (técnico e profissional), tocar abre Relatórios › Eficiência.
 */
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Texto } from '@/componentes/ui/texto';
import { NOMES_CLASSIFICACAO, notaBR, resumoDaEficiencia, TOM_DA_CLASSIFICACAO, type ResumoDaEficiencia } from '@/servidor/eficiencia';
import { useCores } from '@/tema/tema';
import { esp, fonte, tamanho } from '@/tema/tokens';

import { Estrelas } from './estrelas';

export function CartaoEficienciaDaClinica({ org, abreRelatorio }: { org: string; abreRelatorio: boolean }) {
  const c = useCores();
  const [r, setR] = useState<ResumoDaEficiencia | null>(null);
  const [erro, setErro] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      resumoDaEficiencia(org).then(
        (x) => vivo && (setR(x), setErro(false)),
        () => vivo && setErro(true)
      );
      return () => {
        vivo = false;
      };
    }, [org])
  );

  if (erro) return null;
  const variacao = r && r.indice !== null && r.antes !== null ? Math.round((r.indice - r.antes) * 10) / 10 : null;
  return (
    <Cartao
      titulo="Eficiência da clínica"
      acao={r?.classificacao ? <Etiqueta texto={NOMES_CLASSIFICACAO[r.classificacao]} tom={TOM_DA_CLASSIFICACAO[r.classificacao]} /> : null}
      onPress={abreRelatorio ? () => router.navigate('/relatorios/eficiencia' as Href) : undefined}>
      {!r ? (
        <Esqueleto linhas={2} />
      ) : r.indice === null ? (
        <Texto suave>Sem nota ainda. A nota aparece quando algum cuidador tiver 5 plantões ou mais na clínica nos últimos 30 dias.</Texto>
      ) : (
        <View style={{ gap: esp[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
            <Text style={{ fontFamily: fonte.titulo, fontSize: tamanho.indicador, color: c.texto }}>{notaBR(r.indice)}</Text>
            {r.estrelas !== null ? <Estrelas valor={r.estrelas} tamanho={20} /> : null}
          </View>
          <Texto suave>{`${r.cuidadores} ${r.cuidadores === 1 ? 'cuidador' : 'cuidadores'} · ${r.plantoes} plantões nos últimos 30 dias`}</Texto>
          {variacao !== null ? (
            <Texto pequeno cor={variacao > 0 ? c.sucesso : variacao < 0 ? c.perigo : c.textoSuave}>
              {variacao === 0 ? 'Igual a 30 dias atrás' : `${variacao > 0 ? '+' : ''}${notaBR(variacao)} em relação a 30 dias atrás`}
            </Texto>
          ) : null}
          {r.critico || r.atencao ? (
            <Texto pequeno cor={r.critico ? c.perigo : c.atencao}>
              {[r.critico ? `${r.critico} em Crítico` : '', r.atencao ? `${r.atencao} em Atenção` : ''].filter(Boolean).join(' · ')}
            </Texto>
          ) : null}
        </View>
      )}
    </Cartao>
  );
}
