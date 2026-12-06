/**
 * avisos.tsx — AvisoFlutuante (sucesso/erro que some sozinho, canto inferior
 * direito) e Faixa (aviso fixo dentro da tela: bloqueios, pendências, erros).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Icone } from '@/componentes/ui/icone';
import { useCores } from '@/tema/tema';
import { corDoTom, esp, fonte, raio, type Tom } from '@/tema/tokens';

type Aviso = { id: number; texto: string; tipo: 'sucesso' | 'erro' };

const Contexto = createContext<((texto: string, tipo?: Aviso['tipo']) => void) | null>(null);

export function AvisosProvider({ children }: { children: ReactNode }) {
  const c = useCores();
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'sucesso') => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a.slice(-2), { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === 'erro' ? 6000 : 3500);
  }, []);
  const valor = useMemo(() => avisar, [avisar]);
  return (
    <Contexto.Provider value={valor}>
      {children}
      <View pointerEvents="box-none" style={{ position: 'fixed' as 'absolute', right: esp[5], bottom: esp[5], gap: esp[2], zIndex: 50, maxWidth: 420 }}>
        {avisos.map((a) => (
          <View
            key={a.id}
            role="status"
            style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], backgroundColor: c.texto, paddingVertical: 10, paddingHorizontal: 14, borderRadius: raio.m, boxShadow: `0 12px 32px ${c.sombra}` } as object}>
            <Icone nome={a.tipo === 'erro' ? 'alerta' : 'ok'} cor={a.tipo === 'erro' ? c.perigo : c.sucesso} />
            <Text style={{ color: c.superficie, fontFamily: fonte.textoMedio, fontSize: 14, flexShrink: 1 }}>{a.texto}</Text>
          </View>
        ))}
      </View>
    </Contexto.Provider>
  );
}

export function useAvisos() {
  const v = useContext(Contexto);
  if (!v) throw new Error('useAvisos fora do AvisosProvider');
  return v;
}

export function Faixa({ tom, texto, children }: { tom: Tom; texto: string; children?: ReactNode }) {
  const c = useCores();
  const { cor, fundo } = corDoTom(c, tom);
  return (
    <View role="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: esp[3], backgroundColor: fundo, borderRadius: raio.m, padding: esp[3], paddingHorizontal: esp[4] }}>
      <View style={{ paddingTop: 1 }}>
        <Icone nome={tom === 'sucesso' ? 'ok' : tom === 'info' ? 'relogio' : 'alerta'} cor={cor} />
      </View>
      <View style={{ flex: 1, gap: esp[2] }}>
        <Text style={{ color: cor, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 21 }}>{texto}</Text>
        {children}
      </View>
    </View>
  );
}
