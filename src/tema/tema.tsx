/**
 * tema.tsx — tema claro ou escuro. A pessoa escolhe em Configurações:
 * "Seguir o sistema" (padrão), "Claro" ou "Escuro". A escolha fica neste
 * navegador (localStorage).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { temas, type Cores } from '@/tema/tokens';

export type PreferenciaDeTema = 'sistema' | 'claro' | 'escuro';

const CHAVE = 'cuidado-origem-clinica.tema';

type Estado = { cores: Cores; escuro: boolean; preferencia: PreferenciaDeTema; escolher: (p: PreferenciaDeTema) => void };

const Contexto = createContext<Estado | null>(null);

function lerPreferencia(): PreferenciaDeTema {
  try {
    const v = globalThis.localStorage?.getItem(CHAVE);
    return v === 'claro' || v === 'escuro' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
}

export function TemaProvider({ children }: { children: ReactNode }) {
  const sistema = useColorScheme();
  const [preferencia, setPreferencia] = useState<PreferenciaDeTema>(lerPreferencia);

  const escolher = useCallback((p: PreferenciaDeTema) => {
    try {
      if (p === 'sistema') globalThis.localStorage?.removeItem(CHAVE);
      else globalThis.localStorage?.setItem(CHAVE, p);
    } catch {
      // sem localStorage: vale só nesta aba
    }
    setPreferencia(p);
  }, []);

  const escuro = preferencia === 'escuro' || (preferencia === 'sistema' && sistema === 'dark');
  const valor = useMemo<Estado>(() => ({ cores: escuro ? temas.escuro : temas.claro, escuro, preferencia, escolher }), [escuro, preferencia, escolher]);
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
