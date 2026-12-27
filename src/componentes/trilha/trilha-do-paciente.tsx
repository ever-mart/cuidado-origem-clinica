/**
 * trilha-do-paciente.tsx — "Preparação do paciente", no topo da página do
 * paciente (assistente do Clínicas, fase 1; aprovado pelo Everson em 26/12/2026).
 *
 * Mostra as etapas do cadastro da equipe à escala, quem faz cada uma e, na
 * etapa em andamento que é de quem está logado, o botão "Continuar", que abre
 * a aba certa. Quem acumula técnico e administrativo vê a trilha inteira como
 * uma sequência só. A trilha some sozinha quando o paciente sai da preparação
 * (todas as vagas dos próximos 7 dias com cuidador). Substitui o cartão
 * "Andamento" que ficava só na aba Contrato.
 */
import { router } from 'expo-router';
import { View } from 'react-native';

import { NOMES_DONO, etapaAtual, type AbaDaTrilha, type Etapa } from '@/componentes/trilha/etapas';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Texto } from '@/componentes/ui/texto';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export function TrilhaDoPaciente({ etapas, abaAtual, aoAbrir }: { etapas: Etapa[]; abaAtual?: string; aoAbrir: (aba: AbaDaTrilha) => void }) {
  const c = useCores();
  const atual = etapaAtual(etapas);
  const feitas = etapas.filter((e) => e.estado === 'feito').length;
  // Um só "Continuar": na primeira etapa em andamento que é de quem está logado.
  const continuar = etapas.find((e) => e.comigo && e.destino);
  // Já na aba da etapa: sem botão (não teria para onde ir); a etiqueta diz que é aqui.
  const aquiMesmo = !!continuar && continuar.destino?.tipo === 'aba' && continuar.destino.aba === abaAtual;
  const abrir = (e: Etapa) => {
    if (!e.destino) return;
    if (e.destino.tipo === 'menu_equipe') router.navigate('/equipe');
    else aoAbrir(e.destino.aba);
  };
  return (
    <Cartao titulo="Preparação do paciente" acao={<Texto suave>{`${feitas} de ${etapas.length} etapas`}</Texto>} gap={esp[1]}>
      {etapas.map((e) => {
        const destaque = e === atual;
        return (
          <View key={e.chave} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: esp[3], paddingVertical: esp[2] }}>
            <View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: e.estado === 'feito' ? c.sucesso : e.estado === 'agora' ? c.destaque : c.borda,
                backgroundColor: e.estado === 'feito' ? c.sucesso : c.superficie,
              }}
            />
            <View style={{ flex: 1, minWidth: 220 }}>
              <Texto peso={destaque ? 'forte' : 'normal'} suave={e.estado === 'depois'}>
                {e.titulo}
              </Texto>
              <Texto suave pequeno>
                {e.detalhe}
              </Texto>
            </View>
            {e.estado === 'agora' ? (
              <Etiqueta
                texto={e === continuar && aquiMesmo ? 'Com você, nesta aba' : e.comigo ? 'Com você' : `Com: ${NOMES_DONO[e.dono]}`}
                tom={e.comigo ? 'atencao' : 'neutra'}
                icone={null}
                pequena
              />
            ) : null}
            {e === continuar && !aquiMesmo ? <Botao titulo="Continuar" icone="seta" pequeno onPress={() => abrir(e)} /> : null}
          </View>
        );
      })}
      <Texto suave pequeno>
        A trilha some quando todas as vagas dos próximos 7 dias têm cuidador.
      </Texto>
    </Cartao>
  );
}
