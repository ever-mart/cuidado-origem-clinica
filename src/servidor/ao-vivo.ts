/**
 * ao-vivo.ts — o painel se atualiza sozinho quando o cuidador registra algo no app.
 *
 * O banco manda um aviso pelo canal ao vivo do Supabase (Realtime, broadcast)
 * a cada registro novo, num canal por contrato: "clinica-registros:<contrato>"
 * (migração 20270105120000_clinicas_painel_ao_vivo.sql do Cuidado em Dia). O
 * aviso leva só o id do contrato e se teve plantão ou turno; o painel então busca
 * a novidade pelas funções de sempre. Quem pode ouvir cada canal é o banco que decide (técnico ou equipe
 * do paciente — a mesma regra de ver os registros).
 *
 * Segurança extra, para nada se perder se a conexão cair: ao voltar para a aba
 * do navegador e ao reconectar o canal, a tela também busca de novo.
 *
 * Os contratos e os convites da família têm um canal por clínica,
 * "clinica-contratos:<clínica>" (migração 20270228120000_clinicas_contratos_ao_vivo.sql):
 * o aviso vem vazio e quer dizer "busque de novo" (o familiar aceitou, por exemplo).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { servidor } from '@/servidor/cliente';

/** O app manda os registros em lote: espera um pouco e busca uma vez só. */
const ESPERA_MS = 1500;

/** Situação do canal ao vivo (para mostrar na tela, se precisar). `detalhe`: o que o Supabase respondeu quando falha. */
export type SituacaoAoVivo = { estado: 'conectando' | 'ao_vivo' | 'falhou'; detalhe: string };

/**
 * Abre os canais e chama `aoChegar` a cada aviso, com o id do canal; ou com null
 * quando pode ter perdido avisos (voltou à aba do navegador ou o canal reconectou).
 * Devolve a função que fecha tudo.
 */
function abrirCanais(
  lista: { id: string; canal: string }[],
  evento: string,
  aoChegar: (id: string | null, dados?: Record<string, unknown>) => void,
  aoMudarSituacao?: (s: SituacaoAoVivo) => void
): () => void {
  let ativo = true;
  const canais: RealtimeChannel[] = [];
  const cliente = servidor();
  void (async () => {
    aoMudarSituacao?.({ estado: 'conectando', detalhe: '' });
    try {
      await cliente.realtime.setAuth();
    } catch (e) {
      // Sem o token o canal privado recusa; a busca ao voltar à aba continua valendo.
      console.warn('[ao vivo] setAuth falhou', e);
    }
    if (!ativo) return;
    for (const { id, canal: nome } of lista) {
      let jaConectou = false;
      const canal = cliente
        .channel(nome, { config: { private: true } })
        .on('broadcast', { event: evento }, (m) => {
          if (ativo) aoChegar(id, m.payload as Record<string, unknown> | undefined);
        })
        .subscribe((estado, erro) => {
          if (!ativo) return;
          if (estado !== 'SUBSCRIBED') {
            aoMudarSituacao?.({ estado: estado === 'CLOSED' ? 'conectando' : 'falhou', detalhe: `${estado}${erro?.message ? `: ${erro.message}` : ''}` });
            return;
          }
          aoMudarSituacao?.({ estado: 'ao_vivo', detalhe: '' });
          // Reconectou depois de cair: pode ter perdido avisos.
          if (jaConectou) aoChegar(null);
          jaConectou = true;
        });
      canais.push(canal);
    }
  })();

  const aoVoltar = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') aoChegar(null);
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', aoVoltar);

  return () => {
    ativo = false;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', aoVoltar);
    for (const canal of canais) void cliente.removeChannel(canal);
  };
}

/**
 * Chama `aoMudar` quando chega registro novo de algum dos contratos (enquanto a
 * tela está aberta), quando a aba do navegador volta a ficar visível e quando o
 * canal reconecta. A lista vazia não abre canal nenhum.
 *
 * `aoMudar` recebe os contratos que tiveram registro novo, ou null quando não dá
 * para saber (voltou à aba ou reconectou: pode ter mudado qualquer um), e se algum
 * dos avisos teve plantão ou turno (servidor antigo não diz: conta como teve).
 */
export function useAoVivo(contratos: string[], aoMudar: (mudaram: string[] | null, tevePlantao: boolean) => void): SituacaoAoVivo {
  const [situacao, setSituacao] = useState<SituacaoAoVivo>({ estado: 'conectando', detalhe: '' });
  const ultimo = useRef(aoMudar);
  useEffect(() => {
    ultimo.current = aoMudar;
  }, [aoMudar]);
  const chave = [...new Set(contratos.filter(Boolean))].sort().join(',');

  useFocusEffect(
    useCallback(() => {
      if (!chave) return;
      let ativo = true;
      let espera: ReturnType<typeof setTimeout> | null = null;
      let mudaram: Set<string> | null = new Set();
      let plantao = false;
      const avisar = (contrato: string | null, tevePlantao = true) => {
        if (tevePlantao) plantao = true;
        if (contrato === null) mudaram = null;
        else mudaram?.add(contrato);
        if (espera) clearTimeout(espera);
        espera = setTimeout(() => {
          const lista = mudaram ? [...mudaram] : null;
          const teve = plantao;
          mudaram = new Set();
          plantao = false;
          if (ativo) ultimo.current(lista, teve);
        }, ESPERA_MS);
      };

      const fechar = abrirCanais(
        chave.split(',').map((contrato) => ({ id: contrato, canal: `clinica-registros:${contrato}` })),
        'registro',
        (contrato, dados) => avisar(contrato, dados?.plantao !== false),
        setSituacao
      );

      return () => {
        ativo = false;
        if (espera) clearTimeout(espera);
        fechar();
      };
    }, [chave])
  );
  return situacao;
}

/** Telas abertas que querem saber dos contratos (ver useContratosAoVivo). */
const ouvintesDosContratos = new Set<() => void>();

/**
 * Mantém aberto o canal dos contratos da clínica em uso. Fica só no layout do
 * painel: um canal para todas as telas, sem fechar e reabrir a cada navegação.
 */
export function useCanalDosContratos(clinica: string | null) {
  useEffect(() => {
    if (!clinica) return;
    return abrirCanais([{ id: clinica, canal: `clinica-contratos:${clinica}` }], 'contrato', () => {
      for (const avisar of [...ouvintesDosContratos]) avisar();
    });
  }, [clinica]);
}

/**
 * Chama `aoMudar`, enquanto a tela está aberta, quando um contrato da clínica ou
 * um convite da família muda: o familiar aceitou ou recusou no app, por exemplo.
 */
export function useContratosAoVivo(aoMudar: () => void) {
  const ultimo = useRef(aoMudar);
  useEffect(() => {
    ultimo.current = aoMudar;
  }, [aoMudar]);
  useFocusEffect(
    useCallback(() => {
      const avisar = () => ultimo.current();
      ouvintesDosContratos.add(avisar);
      return () => {
        ouvintesDosContratos.delete(avisar);
      };
    }, [])
  );
}
