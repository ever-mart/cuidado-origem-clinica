/**
 * convites.tsx — convites de clínica recebidos (por exemplo, de uma segunda
 * clínica). Aceitar coloca a clínica na lista para escolher no início.
 */
import { Tela, Texto, Titulo } from '@/componentes/basicos';
import { ConvitesRecebidos } from '@/componentes/convites-recebidos';
import { ComLogin } from '@/sessao/guarda';
import { useSessao } from '@/sessao/sessao';

function Convites() {
  const { recarregarClinicas } = useSessao();
  return (
    <Tela>
      <Titulo>Convites recebidos</Titulo>
      <Texto suave>Convites de clínicas para o seu CPF. Ao aceitar, a clínica passa a aparecer no início do painel.</Texto>
      <ConvitesRecebidos aoResponder={recarregarClinicas} />
    </Tela>
  );
}

export default function TelaDeConvites() {
  return (
    <ComLogin>
      <Convites />
    </ComLogin>
  );
}
