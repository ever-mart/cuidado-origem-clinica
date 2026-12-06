/**
 * guarda.tsx — telas que exigem uma clínica escolhida (o login já é exigido
 * pelo layout do grupo (painel)). Sem clínica, volta para o início, que mostra
 * a escolha ou os convites.
 */
import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';

import { Esqueleto } from '@/componentes/ui/estados';
import { Pagina } from '@/componentes/ui/pagina';
import type { MinhaClinica } from '@/servidor/clinica';
import { useSessao } from '@/sessao/sessao';

export function ComClinica({ children }: { children: (clinica: MinhaClinica) => ReactNode }) {
  const { clinicas, clinica } = useSessao();
  if (clinicas === undefined) {
    return (
      <Pagina>
        <Esqueleto linhas={5} />
      </Pagina>
    );
  }
  if (!clinica) return <Redirect href="/" />;
  return <>{children(clinica)}</>;
}
