/**
 * convites.tsx — convites de clínica recebidos (por exemplo, de uma segunda
 * clínica). Aceitar coloca a clínica na lista para escolher no início.
 */
import { ConvitesRecebidos } from '@/componentes/convites-recebidos';
import { Pagina } from '@/componentes/ui/pagina';
import { useSessao } from '@/sessao/sessao';

export default function TelaDeConvites() {
  const { recarregarClinicas } = useSessao();
  return (
    <Pagina titulo="Convites recebidos" subtitulo="Convites de clínicas para o seu CPF. Ao aceitar, a clínica passa a aparecer no início do painel." estreita>
      <ConvitesRecebidos aoResponder={recarregarClinicas} />
    </Pagina>
  );
}
