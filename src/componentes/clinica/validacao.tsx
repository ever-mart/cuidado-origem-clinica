/**
 * validacao.tsx — card "Validação da clínica": o que a Nexxiva confere para
 * ativar a clínica (CNES, responsáveis e documentos). Fica na tela Clínica,
 * logo depois do Contato da clínica (antes ficava no Início; mudou em 18/12/2026).
 */
import { View } from 'react-native';

import { Cartao } from '@/componentes/ui/cartao';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Icone } from '@/componentes/ui/icone';
import { Texto } from '@/componentes/ui/texto';
import { NOMES_SITUACAO, type DadosDaClinica, type Situacao } from '@/servidor/clinica';
import { useCores } from '@/tema/tema';
import { esp, type Tom } from '@/tema/tokens';

export const TOM_DA_SITUACAO: Record<Situacao, Tom> = { ativa: 'sucesso', suspensa: 'perigo', pendente: 'atencao', em_analise: 'info' };

const ITENS_DA_VALIDACAO: { chave: string; rotulo: string }[] = [
  { chave: 'cnes', rotulo: 'CNES informado' },
  { chave: 'tecnico', rotulo: 'Responsável técnico' },
  { chave: 'administrativo', rotulo: 'Responsável administrativo' },
  { chave: 'alvara_sanitario', rotulo: 'Alvará sanitário conferido' },
  { chave: 'registro_conselho_rt', rotulo: 'Registro do técnico conferido' },
];

export function ValidacaoDaClinica({ dados }: { dados: DadosDaClinica }) {
  const c = useCores();
  return (
    <Cartao titulo="Validação da clínica" acao={<Etiqueta texto={NOMES_SITUACAO[dados.situacao]} tom={TOM_DA_SITUACAO[dados.situacao]} />}>
      <View style={{ gap: esp[2] }}>
        {ITENS_DA_VALIDACAO.map((i) => {
          const falta = dados.pendencias.includes(i.chave);
          return (
            <View key={i.chave} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
              <Icone nome={falta ? 'relogio' : 'ok'} cor={falta ? c.textoSuave : c.sucesso} tamanho={17} />
              <Texto suave={falta}>{i.rotulo}</Texto>
            </View>
          );
        })}
      </View>
    </Cartao>
  );
}
