/**
 * guarda.tsx — telas que exigem login (e, quase todas, uma clínica escolhida).
 */
import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';

import { Tela, Texto } from '@/componentes/basicos';
import type { MinhaClinica } from '@/servidor/clinica';
import { useSessao } from '@/sessao/sessao';

export function ComLogin({ children }: { children: ReactNode }) {
  const { sessao } = useSessao();
  if (sessao === undefined) {
    return (
      <Tela>
        <Texto suave>Carregando…</Texto>
      </Tela>
    );
  }
  if (!sessao) return <Redirect href="/entrar" />;
  return <>{children}</>;
}

/** Exige login e clínica escolhida; sem clínica, volta para o início (que mostra a escolha ou os convites). */
export function ComClinica({ children }: { children: (clinica: MinhaClinica) => ReactNode }) {
  const { sessao, clinicas, clinica } = useSessao();
  if (sessao === undefined || (sessao && clinicas === undefined)) {
    return (
      <Tela>
        <Texto suave>Carregando…</Texto>
      </Tela>
    );
  }
  if (!sessao) return <Redirect href="/entrar" />;
  if (!clinica) return <Redirect href="/" />;
  return <>{children(clinica)}</>;
}
