/**
 * adicionar-familiar.tsx — mais um familiar num contrato em andamento. Usado na
 * página do contrato e na aba Família do paciente: as duas mostram as mesmas
 * pessoas, então quem entra por uma aparece na outra.
 *
 * Quem não tem conta ganha a conta com a senha inicial (só o administrativo),
 * e os dados de acesso aparecem uma vez, logo depois de enviar.
 */
import { useState } from 'react';
import { View } from 'react-native';

import {
  AcessosDosFamiliares,
  faltaNoFamiliar,
  familiarVazio,
  FormularioDoFamiliar,
  paraEnviar,
  temConta,
  type AcessoCriado,
} from '@/componentes/contratos/familiar-do-contrato';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import type { EnvioDoConvite } from '@/servidor/contas';
import { adicionarFamiliar } from '@/servidor/contratos';
import { esp } from '@/tema/tokens';

export function AdicionarFamiliar({
  clinica,
  nomeDaClinica,
  contrato,
  aoTerminar,
  aoAdicionar,
}: {
  clinica: string;
  nomeDaClinica: string;
  contrato: string;
  /** Fechar o formulário (cancelar ou depois de ver os dados de acesso). */
  aoTerminar: () => void;
  /** O convite foi feito: a tela avisa o que houve com o e-mail e recarrega as pessoas. */
  aoAdicionar: (contaCriada: boolean, email: EnvioDoConvite) => void;
}) {
  const [familiar, setFamiliar] = useState(familiarVazio);
  const [acesso, setAcesso] = useState<AcessoCriado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const falta = faltaNoFamiliar(familiar);

  if (acesso) {
    return (
      <View style={{ gap: esp[3] }}>
        <AcessosDosFamiliares acessos={[acesso]} nomeDaClinica={nomeDaClinica} />
        <View style={{ flexDirection: 'row' }}>
          <Botao titulo="Pronto" onPress={aoTerminar} />
        </View>
      </View>
    );
  }

  const enviar = () => {
    setErro(null);
    setOcupado(true);
    adicionarFamiliar(contrato, paraEnviar(familiar))
      .then(({ conta, email }) => {
        const criada = conta === 'criada' && !temConta(familiar);
        aoAdicionar(criada, email);
        if (criada) {
          setAcesso({ nome: familiar.nome.trim(), cpf: familiar.cpf.replace(/\D/g, ''), email: familiar.email.trim().toLowerCase(), senha: familiar.senha, envio: email });
        } else {
          aoTerminar();
        }
      })
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : String(e)))
      .finally(() => setOcupado(false));
  };

  return (
    <View style={{ gap: esp[3] }}>
      <FormularioDoFamiliar
        clinica={clinica}
        titulo="Adicionar familiar (só acompanha)"
        explicacao="Recebe o convite por e-mail e no app e entra nas pessoas do contrato."
        valor={familiar}
        aoMudar={setFamiliar}
      />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
        <Botao titulo="Cancelar" variante="secundario" desabilitado={ocupado} onPress={aoTerminar} />
        <Botao titulo="Adicionar e enviar o convite" icone="convite" ocupado={ocupado} desabilitado={falta !== null} onPress={enviar} />
      </View>
    </View>
  );
}
