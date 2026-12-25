/**
 * endereco-pelo-cep.ts — ao completar o CEP, preenche rua, bairro, cidade e
 * UF sozinho (25/12/2026). Todos os campos continuam editáveis.
 * A busca é a mesma do app Cuidado em Dia (ViaCEP e, de reserva, BrasilAPI).
 */
import { useEffect, useRef, useState } from 'react';

import type { Endereco } from '@/regras/campos/mascaras';
import { buscarCep, type ResultadoCep } from '@/servicos/cep';

const soDigitos = (v: string) => v.replace(/\D/g, '');

/**
 * Devolve `mudarCep` (guarda só os números e, ao completar 8, busca) e o que
 * mostrar embaixo do campo: `buscando` ou `aviso`.
 *
 * A resposta demora um pouco, e enquanto isso a pessoa pode continuar
 * digitando. Por isso o resultado é aplicado sobre o endereço mais recente,
 * sem apagar o que ela mudou durante a busca, e é descartado se o CEP já for
 * outro ou se o formulário tiver sido fechado.
 */
export function useEnderecoPeloCep(valor: Endereco, aoMudar: (v: Endereco) => void) {
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const recente = useRef({ valor, aoMudar });
  const pedido = useRef(0);

  useEffect(() => {
    recente.current = { valor, aoMudar };
  });
  useEffect(
    () => () => {
      pedido.current = -1;
    },
    []
  );

  async function buscar(antes: Endereco) {
    const meu = ++pedido.current;
    setBuscando(true);
    let achado: ResultadoCep | null = null;
    let problema: string | null = null;
    try {
      achado = await buscarCep(antes.cep);
    } catch (e) {
      problema = e instanceof Error ? e.message : String(e);
    }
    if (pedido.current !== meu) return;
    setBuscando(false);
    const { valor: atual, aoMudar: avisarMudanca } = recente.current;
    if (soDigitos(atual.cep) !== antes.cep) return;
    if (!achado) {
      setAviso(problema);
      return;
    }
    // CEP de cidade inteira vem sem rua e bairro: os que estavam só ficam se a cidade for a mesma.
    const outraCidade = !!antes.cidade.trim() && antes.cidade.trim().toLowerCase() !== achado.cidade.toLowerCase();
    const novo = { ...atual };
    for (const campo of ['rua', 'bairro', 'cidade', 'uf'] as const) {
      if (atual[campo] !== antes[campo]) continue; // a pessoa mudou durante a busca
      if (achado[campo] || outraCidade) novo[campo] = achado[campo];
    }
    avisarMudanca(novo);
    if (!achado.rua) setAviso('CEP da cidade inteira: digite a rua.');
  }

  function mudarCep(texto: string) {
    const cep = soDigitos(texto).slice(0, 8);
    const novo = { ...valor, cep };
    aoMudar(novo);
    if (cep === soDigitos(valor.cep)) return;
    pedido.current++; // a busca do CEP anterior não vale mais
    setAviso(null);
    setBuscando(false);
    if (cep.length === 8) void buscar(novo);
  }

  return { mudarCep, buscando, aviso };
}
