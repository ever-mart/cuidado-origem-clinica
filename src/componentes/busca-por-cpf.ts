/**
 * busca-por-cpf.ts — campo de busca "nome ou CPF" das listas Equipe, Pacientes
 * e Contratos (pedido de 20/12/2026). O CPF não fica guardado aberto: quando o
 * texto é um CPF válido, o servidor (função "contas") devolve os ids que têm
 * esse CPF e a tela mostra só eles. Com nome, a tela filtra como antes.
 */
import { useEffect, useState } from 'react';

import { cpfValido } from '@/componentes/cpf-do-familiar';
import { buscarPorCpf, type AchadosPeloCpf } from '@/servidor/contas';

/** O texto parece um CPF (só números, pontos, traço e espaços)? */
export const pareceCpf = (texto: string) => /^[\d.\-\s]+$/.test(texto.trim()) && texto.replace(/\D/g, '').length > 0;

export type BuscaPorCpf = {
  /** O texto é um CPF (completo ou não): a tela não filtra pelo nome. */
  ehCpf: boolean;
  /** Resultado do servidor para um CPF válido; null enquanto não há. */
  achados: AchadosPeloCpf | null;
  carregando: boolean;
  /** Aviso para mostrar (CPF inválido, limite de consultas, erro). */
  aviso: string | null;
};

/** buscaNumero = true quando a lista também busca por número (Contratos): aí só é CPF com 11 números ou com ponto/traço. */
export function useBuscaPorCpf(clinica: string, texto: string, buscaNumero = false): BuscaPorCpf {
  const digitos = texto.replace(/\D/g, '');
  const ehCpf = pareceCpf(texto) && (!buscaNumero || digitos.length >= 11 || /[.-]/.test(texto));
  const completo = ehCpf && digitos.length === 11;
  const valido = completo && cpfValido(digitos);
  const [estado, setEstado] = useState<{ cpf: string; achados: AchadosPeloCpf | null; erro: string | null } | null>(null);

  useEffect(() => {
    if (!valido) return;
    let vivo = true;
    buscarPorCpf(clinica, digitos).then(
      (achados) => vivo && setEstado({ cpf: digitos, achados, erro: null }),
      (e: unknown) => vivo && setEstado({ cpf: digitos, achados: null, erro: e instanceof Error ? e.message : String(e) })
    );
    return () => {
      vivo = false;
    };
  }, [clinica, digitos, valido]);

  const atual = valido && estado?.cpf === digitos ? estado : null;
  return {
    ehCpf,
    achados: atual?.achados ?? null,
    carregando: valido && !atual,
    aviso: completo && !valido ? 'CPF inválido. Confira os números.' : (atual?.erro ?? (ehCpf && !completo ? 'Digite os 11 números do CPF.' : null)),
  };
}
