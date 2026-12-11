/**
 * tema.tsx — paleta e aparência, escolhidas em Configurações (como no app
 * Cuidado em Dia):
 *  - paleta: Nexxiva (padrão), Cuidado em Dia ou Alto contraste;
 *  - aparência: "Seguir o sistema" (padrão), "Claro" ou "Escuro".
 * As escolhas ficam neste navegador (localStorage).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { chaveDoNavegador } from '@/servidor/ambiente';
import { PALETAS, type Cores, type NomeDaPaleta } from '@/tema/tokens';

export type PreferenciaDeTema = 'sistema' | 'claro' | 'escuro';

const CHAVE_APARENCIA = chaveDoNavegador('cuidado-origem-clinica.tema');
const CHAVE_PALETA = chaveDoNavegador('cuidado-origem-clinica.paleta');

type Estado = {
  cores: Cores;
  escuro: boolean;
  preferencia: PreferenciaDeTema;
  paleta: NomeDaPaleta;
  escolher: (p: PreferenciaDeTema) => void;
  escolherPaleta: (p: NomeDaPaleta) => void;
};

const Contexto = createContext<Estado | null>(null);

function ler(chave: string): string | null {
  try {
    return globalThis.localStorage?.getItem(chave) ?? null;
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string | null) {
  try {
    if (valor === null) globalThis.localStorage?.removeItem(chave);
    else globalThis.localStorage?.setItem(chave, valor);
  } catch {
    // sem localStorage: vale só nesta aba
  }
}

function lerPreferencia(): PreferenciaDeTema {
  const v = ler(CHAVE_APARENCIA);
  return v === 'claro' || v === 'escuro' ? v : 'sistema';
}

function lerPaleta(): NomeDaPaleta {
  const v = ler(CHAVE_PALETA);
  return v === 'cuidado' || v === 'contraste' ? v : 'nexxiva';
}

export function TemaProvider({ children }: { children: ReactNode }) {
  const sistema = useColorScheme();
  const [preferencia, setPreferencia] = useState<PreferenciaDeTema>(lerPreferencia);
  const [paleta, setPaleta] = useState<NomeDaPaleta>(lerPaleta);

  const escolher = useCallback((p: PreferenciaDeTema) => {
    gravar(CHAVE_APARENCIA, p === 'sistema' ? null : p);
    setPreferencia(p);
  }, []);

  const escolherPaleta = useCallback((p: NomeDaPaleta) => {
    gravar(CHAVE_PALETA, p === 'nexxiva' ? null : p);
    setPaleta(p);
  }, []);

  const escuro = preferencia === 'escuro' || (preferencia === 'sistema' && sistema === 'dark');
  const valor = useMemo<Estado>(
    () => ({ cores: escuro ? PALETAS[paleta].escuro : PALETAS[paleta].claro, escuro, preferencia, paleta, escolher, escolherPaleta }),
    [escuro, preferencia, paleta, escolher, escolherPaleta]
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useTema(): Estado {
  const v = useContext(Contexto);
  if (!v) throw new Error('useTema fora do TemaProvider');
  return v;
}

export function useCores(): Cores {
  return useTema().cores;
}
