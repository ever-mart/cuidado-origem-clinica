/**
 * so-gestao.tsx — quem usa as telas de Mensagens:
 *  - Equipe: só o responsável técnico e o administrativo;
 *  - Suporte Nexxiva (`suporte`): também os profissionais (pedido de 19/12/2026).
 * Para os outros, explica onde falar com a clínica.
 */
import type { ReactNode } from 'react';

import { Cartao } from '@/componentes/ui/cartao';
import { EstadoVazio } from '@/componentes/ui/estados';
import { Pagina } from '@/componentes/ui/pagina';
import type { MinhaClinica } from '@/servidor/clinica';
import { ComClinica } from '@/sessao/guarda';

/** Técnico ou administrativo (mensagens da equipe, limpar conversas). */
export const ehDaGestao = (c: MinhaClinica) => c.tecnico || c.administrativo;
/** Técnico, administrativo ou profissional (Suporte Nexxiva da clínica). */
export const falaComOSuporte = (c: MinhaClinica) => c.tecnico || c.administrativo || c.profissional;

export function SoGestao({ children, suporte }: { children: (clinica: MinhaClinica) => ReactNode; suporte?: boolean }) {
  return (
    <ComClinica>
      {(clinica) =>
        (suporte ? falaComOSuporte(clinica) : ehDaGestao(clinica)) ? (
          children(clinica)
        ) : (
          <Pagina titulo="Mensagens">
            <Cartao>
              <EstadoVazio
                icone="convite"
                titulo={suporte ? 'Só para o técnico, o administrativo e os coordenadores de cuidados' : 'Só para o técnico e o administrativo'}
                texto={
                  suporte
                    ? 'O Suporte Nexxiva da clínica fica com o responsável técnico, o administrativo e os coordenadores de cuidados. Para falar com a clínica, use o app: menu ⋮ → Chat com a clínica.'
                    : 'As mensagens da equipe ficam com o responsável técnico e o administrativo. Para falar com a clínica, use o app: menu ⋮ → Chat com a clínica.'
                }
              />
            </Cartao>
          </Pagina>
        )
      }
    </ComClinica>
  );
}
