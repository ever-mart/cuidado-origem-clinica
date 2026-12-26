/**
 * pacientes-em-preparacao.tsx — cartão do Início com os pacientes que ainda
 * estão sendo preparados (assistente do Clínicas, fase 1; aprovado pelo Everson
 * em 26/12/2026).
 *
 * Uma linha por paciente, com a etapa atual. Primeiro o que é "Com você"
 * (conforme a função de quem abre: administrativo, técnico ou os dois), depois o
 * que está com outra pessoa. O botão abre o paciente na aba da etapa.
 * Só aparece quando há algum paciente em preparação. As mesmas linhas aparecem
 * na gaveta do assistente (ícone da barra de cima, 26/12/2026).
 */
import { router } from 'expo-router';

import { NOMES_DONO, etapaAtual, type Etapa } from '@/componentes/trilha/etapas';
import type { TrilhaDoPaciente } from '@/componentes/trilha/use-trilha';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Pendencia } from '@/componentes/ui/pendencia';
import { Texto } from '@/componentes/ui/texto';
import { nomeDoPaciente, type Paciente } from '@/servidor/pacientes';

type Linha = { p: Paciente; etapa: Etapa };

/** Os pacientes em preparação, os que são "com você" primeiro. */
export function linhasEmPreparacao(pacientes: Paciente[], trilhas: Map<string, TrilhaDoPaciente>): Linha[] {
  return pacientes
    .map((p) => {
      const t = trilhas.get(p.contrato);
      const etapa = t?.emPreparacao ? etapaAtual(t.etapas) : null;
      return etapa ? { p, etapa } : null;
    })
    .filter((x): x is Linha => x !== null)
    .sort((a, b) => Number(b.etapa.comigo) - Number(a.etapa.comigo) || nomeDoPaciente(a.p).localeCompare(nomeDoPaciente(b.p), 'pt-BR'));
}

/** As linhas (também usadas na gaveta do assistente, aberta pelo ícone da barra de cima). */
export function LinhasEmPreparacao({ linhas, aoIr }: { linhas: Linha[]; aoIr?: () => void }) {
  return (
    <>
      {linhas.map(({ p, etapa }, i) => (
        <Pendencia
          key={p.contrato}
          primeira={i === 0}
          tom={etapa.comigo ? 'atencao' : 'info'}
          icone={etapa.comigo ? 'paciente' : 'relogio'}
          titulo={`${nomeDoPaciente(p)}: ${etapa.titulo.toLowerCase()}`}
          detalhe={etapa.comigo ? etapa.detalhe : `${etapa.detalhe} Com: ${NOMES_DONO[etapa.dono]}.`}
          acao={
            <Botao
              titulo={etapa.comigo ? 'Continuar' : 'Abrir'}
              variante={etapa.comigo ? 'primario' : 'secundario'}
              pequeno
              onPress={() => {
                aoIr?.();
                if (etapa.comigo && etapa.destino?.tipo === 'menu_equipe') router.navigate('/equipe');
                else
                  router.push({
                    pathname: '/pacientes/[contrato]',
                    params: { contrato: p.contrato, aba: etapa.comigo && etapa.destino?.tipo === 'aba' ? etapa.destino.aba : 'contrato' },
                  });
              }}
            />
          }
        />
      ))}
    </>
  );
}

export function CartaoPacientesEmPreparacao({ pacientes, trilhas }: { pacientes: Paciente[]; trilhas: Map<string, TrilhaDoPaciente> }) {
  const linhas = linhasEmPreparacao(pacientes, trilhas);
  if (linhas.length === 0) return null;
  const comigo = linhas.filter((l) => l.etapa.comigo).length;
  return (
    <Cartao
      titulo="Pacientes em preparação"
      acao={<Texto suave>{comigo === 0 ? 'nenhum com você' : comigo === 1 ? '1 com você' : `${comigo} com você`}</Texto>}
      gap={0}>
      <LinhasEmPreparacao linhas={linhas} />
    </Cartao>
  );
}
