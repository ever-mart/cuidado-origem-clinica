/**
 * lista-por-pagina.ts — o que as telas Pacientes e Contratos têm em comum
 * (28/12/2026): situação, letra, busca (nome ou CPF) e página. O banco filtra,
 * ordena pelo nome do paciente e manda só os 10 da página, para a tela abrir
 * mais rápido em clínicas com muitos pacientes.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useBuscaPorCpf } from '@/componentes/busca-por-cpf';
import { useContratosAoVivo } from '@/servidor/ao-vivo';
import type { PedidoDePagina } from '@/servidor/paginas';

/** Espera a pessoa parar de digitar antes de buscar no banco. */
const ESPERA_DA_BUSCA_MS = 350;

/**
 * `pedir`: função fixa (fora do componente) que busca a página no banco.
 * `buscaNumero`: a lista também busca por número (Contratos).
 */
export function useListaPorPagina<F extends string, D extends { pagina: number }>(
  clinica: string,
  filtroInicial: F,
  pedir: (clinica: string, pedido: PedidoDePagina<F>) => Promise<D>,
  buscaNumero = false
) {
  const [dados, setDados] = useState<D | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [filtro, setFiltro] = useState<F>(filtroInicial);
  const [letra, setLetra] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTermo(busca.trim()), ESPERA_DA_BUSCA_MS);
    return () => clearTimeout(t);
  }, [busca]);

  const peloCpf = useBuscaPorCpf(clinica, busca, buscaNumero);
  const contratos = peloCpf.ehCpf ? (peloCpf.achados?.contratos ?? null) : null;
  // CPF incompleto, inválido ou ainda sendo procurado: não há o que pedir ao banco.
  const semPedido = peloCpf.ehCpf && !contratos;
  const nome = peloCpf.ehCpf ? null : termo || null;

  // Só vale a resposta do último pedido (quem troca de letra depressa não vê a lista errada).
  const ultimo = useRef(0);
  const carregar = useCallback(async () => {
    const n = ++ultimo.current;
    if (semPedido) {
      setBuscando(false);
      return;
    }
    setBuscando(true);
    try {
      const r = await pedir(clinica, { filtro, letra, busca: nome, contratos, pagina });
      if (n !== ultimo.current) return;
      setDados(r);
      setPagina(r.pagina);
      setErro(null);
    } catch (e) {
      if (n === ultimo.current) setErro(e instanceof Error ? e.message : String(e));
    } finally {
      if (n === ultimo.current) setBuscando(false);
    }
  }, [pedir, clinica, filtro, letra, nome, contratos, pagina, semPedido]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );
  // O familiar aceitou ou recusou o convite no app: atualiza sozinho.
  useContratosAoVivo(() => void carregar());

  return {
    dados,
    erro,
    buscando,
    filtro,
    letra,
    busca,
    peloCpf,
    /** CPF ainda sem resultado: a lista fica vazia, com o aviso embaixo do campo. */
    semPedido,
    carregar,
    irPara: setPagina,
    escolherFiltro: (f: F) => {
      setFiltro(f);
      setLetra(null);
      setPagina(1);
    },
    /** Escolher uma letra limpa a busca. */
    escolherLetra: (l: string | null) => {
      setLetra(l);
      setBusca('');
      setTermo('');
      setPagina(1);
    },
    /** A busca procura em toda a situação escolhida, não só na letra. */
    mudarBusca: (t: string) => {
      setBusca(t);
      setLetra(null);
      setPagina(1);
    },
  };
}
