/**
 * aparelho.ts — quem é este navegador para o limite de aparelhos do Cuidado em
 * Dia (migrações 20261218120000 e 20261224120000 do banco).
 *
 * Cada navegador ganha um código na primeira vez, guardado no localStorage.
 * O tipo é "painel": 1 painel aberto por conta, sem derrubar o celular nem o
 * Cuidado em Dia na web. Navegador novo pede o código enviado por e-mail.
 */
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';

import { chaveDoNavegador } from '@/servidor/ambiente';

const CHAVE = chaveDoNavegador('cuidado-origem-clinica.aparelho');

export type DadosDoAparelho = { codigo: string; tipo: 'painel'; modelo: string; versao: string };

function codigo(): string {
  try {
    const guardado = globalThis.localStorage?.getItem(CHAVE);
    if (guardado && guardado.length >= 8) return guardado;
    const novo = Crypto.randomUUID();
    globalThis.localStorage?.setItem(CHAVE, novo);
    return novo;
  } catch {
    // Navegador sem localStorage (modo restrito): um código por abertura.
    return Crypto.randomUUID();
  }
}

function sistema(): string {
  const agente = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Android/i.test(agente)) return 'Android';
  if (/iPhone|iPad/i.test(agente)) return 'iOS';
  if (/Windows/i.test(agente)) return 'Windows';
  if (/Mac/i.test(agente)) return 'Mac';
  if (/Linux/i.test(agente)) return 'Linux';
  return '';
}

export function dadosDoAparelho(): DadosDoAparelho {
  return {
    codigo: codigo(),
    tipo: 'painel',
    modelo: ['Painel da clínica', sistema()].filter(Boolean).join(' · '),
    versao: Constants.expoConfig?.version ?? '0.0.0',
  };
}
