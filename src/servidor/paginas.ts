/**
 * paginas.ts — o pedido de uma página das listas Pacientes e Contratos
 * (migração 20270321120000_clinicas_listas_por_pagina.sql do Cuidado em Dia).
 */
export const POR_PAGINA = 10;

export type PedidoDePagina<F> = {
  filtro: F;
  letra: string | null;
  busca: string | null;
  /** Os contratos achados pelo CPF; null = a busca não é por CPF. */
  contratos: string[] | null;
  pagina: number;
};
