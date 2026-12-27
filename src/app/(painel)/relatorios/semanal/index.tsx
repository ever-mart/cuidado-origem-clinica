/**
 * relatorios/semanal/index.tsx — Relatórios › Semanal para a família (etapa 5).
 *
 * A lista da semana escolhida (segunda a domingo): cada paciente com contrato
 * ativo e a situação do relatório (para revisar, rascunho, enviado). Clicar abre
 * a revisão. O técnico vê todos; o profissional, só os pacientes da equipe dele.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Pagina } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import { dataHora } from '@/regras/chat/pdf';
import type { MinhaClinica } from '@/servidor/clinica';
import { NOMES_SITUACAO_SEMANAL, semanaisDaClinica, semanasParaEscolher, type LinhaDoSemanal, type SituacaoDoSemanal } from '@/servidor/semanal';
import { ComClinica } from '@/sessao/guarda';
import type { Tom } from '@/tema/tokens';
import { esp } from '@/tema/tokens';

const TOM: Record<SituacaoDoSemanal, Tom> = { pendente: 'atencao', rascunho: 'info', enviado: 'sucesso' };

function Semanais({ clinica }: { clinica: MinhaClinica }) {
  const [semanas] = useState(() => semanasParaEscolher(new Date()));
  const [semana, setSemana] = useState(semanas[0].valor);
  const [lista, setLista] = useState<LinhaDoSemanal[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      setLista(null);
      setErro(null);
      semanaisDaClinica(clinica.id, semana)
        .then((l) => vivo && setLista(l))
        .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
      return () => {
        vivo = false;
      };
    }, [clinica.id, semana])
  );

  const conta = (s: SituacaoDoSemanal) => (lista ?? []).filter((x) => x.situacao === s).length;
  const abrir = (x: LinhaDoSemanal) =>
    router.push({ pathname: '/relatorios/semanal/[contrato]', params: { contrato: x.contrato, semana, paciente: x.paciente } });

  return (
    <View style={{ gap: esp[4] }}>
      <Filtros opcoes={semanas} valor={semana} aoEscolher={setSemana} />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {lista === null && !erro ? (
        <Cartao>
          <Esqueleto linhas={5} />
        </Cartao>
      ) : null}
      {lista ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3] }}>
            <Indicador icone="relogio" rotulo="Para revisar" valor={String(conta('pendente') + conta('rascunho'))} detalhe="ainda não enviados" tom={conta('pendente') + conta('rascunho') ? 'atencao' : undefined} />
            <Indicador icone="mandar" rotulo="Enviados" valor={String(conta('enviado'))} detalhe={`de ${lista.length} pacientes`} tom={lista.length && conta('enviado') === lista.length ? 'sucesso' : undefined} />
          </View>
          <Cartao titulo="Pacientes" semRespiro gap={esp[2]}>
            {lista.length ? (
              <Tabela
                linhas={lista}
                chave={(x) => x.contrato}
                aoEscolher={abrir}
                colunas={[
                  { titulo: 'Paciente', peso: 2, celula: (x) => <Texto peso="medio">{x.paciente}</Texto> },
                  { titulo: 'Situação', celula: (x) => <Etiqueta texto={NOMES_SITUACAO_SEMANAL[x.situacao]} tom={TOM[x.situacao]} /> },
                  {
                    titulo: 'Enviado',
                    prioridade: 2,
                    peso: 1.5,
                    celula: (x) => <Texto suave>{x.enviado_em ? `${dataHora(x.enviado_em)}${x.enviado_por ? ` · ${x.enviado_por}` : ''}` : x.salvo_em ? 'rascunho salvo' : '—'}</Texto>,
                  },
                ]}
              />
            ) : (
              <View style={{ paddingHorizontal: esp[5], paddingBottom: esp[4] }}>
                <EstadoVazio icone="paciente" titulo="Nenhum paciente nesta semana" texto="Aparecem os pacientes com contrato ativo na semana escolhida." />
              </View>
            )}
          </Cartao>
          <Texto suave pequeno>
            O relatório usa os registros de segunda a domingo. Revise, escreva um recado se quiser e envie: a família recebe um aviso no celular e vê no app, em
            Relatórios › Relatórios da clínica. Depois de enviado, não muda mais. Não entram nomes dos cuidadores, eficiência, horas nem observações internas dos plantões.
          </Texto>
        </>
      ) : null}
    </View>
  );
}

function PaginaSemanal({ clinica }: { clinica: MinhaClinica }) {
  if (!clinica.tecnico && !clinica.profissional) {
    return (
      <Pagina titulo="Semanal para a família">
        <EstadoVazio icone="arquivo" titulo="Sem acesso" texto="O relatório semanal é revisado pelo responsável técnico e pelos coordenadores de cuidados da equipe do paciente." />
      </Pagina>
    );
  }
  return (
    <Pagina titulo="Semanal para a família" subtitulo="Relatórios · revisar e enviar o relatório da semana">
      <Semanais clinica={clinica} />
    </Pagina>
  );
}

export default function TelaSemanal() {
  return <ComClinica>{(clinica) => <PaginaSemanal clinica={clinica} />}</ComClinica>;
}
