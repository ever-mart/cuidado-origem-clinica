/**
 * gaveta-do-assistente.tsx — o assistente de passo a passo, aberto pelo ícone da
 * barra de cima (pedido do Everson em 26/12/2026: o ícone substituiu o de
 * Configurações, que continua no menu lateral).
 *
 * Primeiro passo: "Criar o contrato" (paciente novo; pedido do Everson em
 * 26/12/2026), que abre o Novo contrato no menu Contratos. Depois, os pacientes em preparação com a etapa atual de cada um, primeiro o
 * que é "com você" (administrativo, técnico, os dois ou coordenador de
 * cuidados). "Continuar" leva à tela da etapa e fecha a gaveta.
 * Os dados só são lidos com a gaveta aberta.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { LinhasEmPreparacao, linhasEmPreparacao } from '@/componentes/trilha/pacientes-em-preparacao';
import { useTrilha } from '@/componentes/trilha/use-trilha';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Pendencia } from '@/componentes/ui/pendencia';
import { Texto, Titulo } from '@/componentes/ui/texto';
import type { MinhaClinica } from '@/servidor/clinica';
import { listarPacientes, type Paciente } from '@/servidor/pacientes';

function Conteudo({ clinica, aoFechar }: { clinica: MinhaClinica; aoFechar: () => void }) {
  const [pacientes, setPacientes] = useState<Paciente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // Lê ao abrir (o conteúdo só existe com a gaveta aberta).
  useEffect(() => {
    let vivo = true;
    listarPacientes(clinica.id).then(
      (ps) => vivo && (setPacientes(ps), setErro(null)),
      (e: unknown) => vivo && setErro(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [clinica.id]);
  const trilhas = useTrilha(clinica, pacientes ?? []);
  const linhas = pacientes ? linhasEmPreparacao(pacientes, trilhas) : [];
  const comigo = linhas.filter((l) => l.etapa.comigo).length;
  return (
    <>
      {/* Primeiro passo de todo paciente novo: o contrato (pedido do Everson em 26/12/2026). */}
      <Cartao titulo="Paciente novo" gap={0}>
        <PassoDoContrato clinica={clinica} aoFechar={aoFechar} />
      </Cartao>
      <Titulo nivel={3}>Pacientes em preparação</Titulo>
      {erro ? (
        <Faixa tom="perigo" texto={erro} />
      ) : !pacientes ? (
        <Esqueleto linhas={4} />
      ) : linhas.length === 0 ? (
        <Texto suave>Nenhum paciente em preparação: todos os pacientes com contrato já têm cuidador em todas as vagas dos próximos 7 dias.</Texto>
      ) : (
        <>
          <Texto suave>{comigo === 0 ? 'Nenhuma etapa com você agora.' : comigo === 1 ? '1 paciente espera uma etapa sua.' : `${comigo} pacientes esperam uma etapa sua.`}</Texto>
          <LinhasEmPreparacao linhas={linhas} aoIr={aoFechar} />
        </>
      )}
    </>
  );
}

/** "1. Criar o contrato": abre o Novo contrato (só o administrativo cria). */
function PassoDoContrato({ clinica, aoFechar }: { clinica: MinhaClinica; aoFechar: () => void }) {
  const podeCriar = clinica.administrativo && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';
  const detalhe = !clinica.administrativo
    ? 'Todo paciente começa pelo contrato, criado pelo responsável administrativo no menu Contratos.'
    : clinica.situacao !== 'ativa'
      ? 'A clínica precisa estar ativa pela Nexxiva para criar contratos.'
      : clinica.cobranca === 'somente_leitura'
        ? 'Novos contratos estão bloqueados enquanto o pagamento está em atraso.'
        : 'Comece por aqui: dados do paciente, familiar responsável e aviso prévio. Depois eu mostro as próximas etapas.';
  return (
    <Pendencia
      primeira
      tom={podeCriar ? 'atencao' : 'info'}
      icone="arquivo"
      titulo="1. Criar o contrato"
      detalhe={detalhe}
      acao={
        podeCriar ? (
          <Botao
            titulo="Criar contrato"
            icone="mais"
            pequeno
            onPress={() => {
              aoFechar();
              router.navigate({ pathname: '/contratos', params: { novo: '1' } });
            }}
          />
        ) : undefined
      }
    />
  );
}

export function GavetaDoAssistente({ clinica, aberta, aoFechar }: { clinica: MinhaClinica; aberta: boolean; aoFechar: () => void }) {
  return (
    <Gaveta aberta={aberta} titulo="Assistente de passo a passo" subtitulo="Do contrato à escala, onde cada paciente parou" aoFechar={aoFechar}>
      {aberta ? <Conteudo clinica={clinica} aoFechar={aoFechar} /> : null}
    </Gaveta>
  );
}
