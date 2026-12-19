/**
 * so-gestao.tsx — as telas de Mensagens (Equipe e Suporte Nexxiva) são só do
 * responsável técnico e do administrativo. Para os outros, explica onde falar
 * com a clínica.
 */
import type { ReactNode } from 'react';

import { Cartao } from '@/componentes/ui/cartao';
import { EstadoVazio } from '@/componentes/ui/estados';
import { Pagina } from '@/componentes/ui/pagina';
import type { MinhaClinica } from '@/servidor/clinica';
import { ComClinica } from '@/sessao/guarda';

export function SoGestao({ children }: { children: (clinica: MinhaClinica) => ReactNode }) {
  return (
    <ComClinica>
      {(clinica) =>
        clinica.tecnico || clinica.administrativo ? (
          children(clinica)
        ) : (
          <Pagina titulo="Mensagens">
            <Cartao>
              <EstadoVazio
                icone="convite"
                titulo="Só para o técnico e o administrativo"
                texto="As mensagens da equipe e o Suporte Nexxiva da clínica ficam com o responsável técnico e o administrativo. Para falar com a clínica, use o app: menu ⋮ → Chat com a clínica."
              />
            </Cartao>
          </Pagina>
        )
      }
    </ComClinica>
  );
}
