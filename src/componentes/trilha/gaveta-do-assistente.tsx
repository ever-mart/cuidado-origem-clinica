/**
 * gaveta-do-assistente.tsx — o assistente de passo a passo, aberto pelo ícone da
 * barra de cima (pedido do Everson em 26/12/2026: o ícone substituiu o de
 * Configurações, que continua no menu lateral).
 *
 * Mostra os pacientes em preparação com a etapa atual de cada um, primeiro o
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
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto } from '@/componentes/ui/texto';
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
  if (erro) return <Faixa tom="perigo" texto={erro} />;
  if (!pacientes) return <Esqueleto linhas={4} />;
  const linhas = linhasEmPreparacao(pacientes, trilhas);
  if (linhas.length === 0) {
    return (
      <EstadoVazio
        icone="assistente"
        titulo="Nenhum paciente em preparação"
        texto="Todos os pacientes com contrato já têm cuidador em todas as vagas dos próximos 7 dias."
        acao={
          clinica.administrativo ? (
            <Botao
              titulo="Ver os contratos"
              icone="arquivo"
              variante="secundario"
              pequeno
              onPress={() => {
                aoFechar();
                router.navigate('/contratos');
              }}
            />
          ) : undefined
        }
      />
    );
  }
  const comigo = linhas.filter((l) => l.etapa.comigo).length;
  return (
    <>
      <Texto suave>{comigo === 0 ? 'Nenhuma etapa com você agora.' : comigo === 1 ? '1 paciente espera uma etapa sua.' : `${comigo} pacientes esperam uma etapa sua.`}</Texto>
      <LinhasEmPreparacao linhas={linhas} aoIr={aoFechar} />
    </>
  );
}

export function GavetaDoAssistente({ clinica, aberta, aoFechar }: { clinica: MinhaClinica; aberta: boolean; aoFechar: () => void }) {
  return (
    <Gaveta aberta={aberta} titulo="Assistente de passo a passo" subtitulo="Do contrato à escala, onde cada paciente parou" aoFechar={aoFechar}>
      {aberta ? <Conteudo clinica={clinica} aoFechar={aoFechar} /> : null}
    </Gaveta>
  );
}
