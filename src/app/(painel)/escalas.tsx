/**
 * escalas.tsx — Escalas: quem cuida de cada paciente em cada turno (pedido do
 * Everson em 20/12/2026). Técnico e administrativo. O conteúdo está em
 * componentes/escalas/painel-de-escalas.tsx (usado também na aba Escala da
 * página do paciente).
 */
import { Redirect } from 'expo-router';

import { PainelDeEscalas } from '@/componentes/escalas/painel-de-escalas';
import { Pagina } from '@/componentes/ui/pagina';
import { useSessao } from '@/sessao/sessao';

export default function TelaEscalas() {
  const { clinica } = useSessao();
  if (!clinica || (!clinica.tecnico && !clinica.administrativo)) return <Redirect href="/" />;
  return (
    <Pagina titulo="Escalas" subtitulo="Quem cuida de cada paciente em cada turno. A escala fixa se repete toda semana; trocas valem só para o dia." larga>
      <PainelDeEscalas org={clinica.id} />
    </Pagina>
  );
}
