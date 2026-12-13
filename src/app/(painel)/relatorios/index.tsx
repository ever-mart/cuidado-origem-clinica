/**
 * relatorios/index.tsx — "Relatórios" sem subitem: abre o primeiro que a pessoa vê
 * (Horas trabalhadas para técnico e administrativo; Eficiência para o profissional).
 */
import { Redirect, type Href } from 'expo-router';

import { ComClinica } from '@/sessao/guarda';

export default function Relatorios() {
  return (
    <ComClinica>
      {(c) => <Redirect href={(c.tecnico || c.administrativo ? '/relatorios/horas' : '/relatorios/eficiencia') as Href} />}
    </ComClinica>
  );
}
