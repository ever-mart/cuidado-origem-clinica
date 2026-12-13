/**
 * relatorios/index.tsx — "Relatórios" sem subitem: abre o primeiro (Horas trabalhadas).
 */
import { Redirect, type Href } from 'expo-router';

export default function Relatorios() {
  return <Redirect href={'/relatorios/horas' as Href} />;
}
