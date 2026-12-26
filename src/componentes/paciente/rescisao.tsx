/**
 * rescisao.tsx — página do paciente → Contrato: a rescisão (etapa 6, protótipo
 * aprovado em 09/12/2026: telas P1, P2 e P3).
 *
 *  - P1: o administrativo pede a rescisão (motivo e observação); o fim é o
 *    aviso prévio do contrato a partir de hoje.
 *  - P2: durante o aviso, a contagem e o andamento (quem pediu, família
 *    avisada, escolha do familiar responsável, lembretes e o fim). Só quem pediu
 *    desiste (a clínica aqui; a família no app).
 *  - P3: depois do fim, o resumo (período, quem pediu, caminho da família).
 * O fim acontece na tarefa diária do servidor, no dia marcado.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { Chip, Chips } from '@/componentes/paciente/plano/comum';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto } from '@/componentes/ui/texto';
import { desistirRescisao, NOMES_CAMINHO, pedirRescisao, type PacienteDetalhado } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

const MOTIVOS = ['A família pediu', 'Fim do atendimento', 'Inadimplência', 'Outro'] as const;
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
const DIA = 86_400_000;

/** Dias inteiros até o fim (nunca negativo). */
export function diasAteOFim(iso: string | null, agora: Date = new Date()): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((Date.parse(iso) - agora.getTime()) / DIA));
}

export function GavetaPedirRescisao({ p, aoFechar, aoPedir }: { p: PacienteDetalhado; aoFechar: () => void; aoPedir: () => void }) {
  const avisar = useAvisos();
  const [motivo, setMotivo] = useState<string | null>(null);
  const [outro, setOutro] = useState('');
  const [observacao, setObservacao] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [fimPrevisto] = useState(() => new Date(Date.now() + p.avisoPrevioDias * DIA).toISOString());
  const motivoFinal = motivo === 'Outro' ? outro.trim() : motivo;

  async function confirmar() {
    if (!motivoFinal) return avisar('Escolha o motivo da rescisão.', 'erro');
    setOcupado(true);
    try {
      const fim = await pedirRescisao(p.contrato, motivoFinal, observacao.trim());
      avisar(`Rescisão pedida. O contrato termina em ${data(fim)}. A família foi avisada no app.`);
      aoPedir();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Gaveta
      aberta
      titulo="Pedir rescisão"
      subtitulo={p.nome ?? undefined}
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao titulo="Cancelar" variante="discreto" onPress={aoFechar} />
          <Botao titulo="Confirmar rescisão" variante="perigo" ocupado={ocupado} onPress={() => void confirmar()} />
        </>
      }>
      <Texto peso="forte">Motivo</Texto>
      <Chips>
        {MOTIVOS.map((m) => (
          <Chip key={m} texto={m} selecionado={motivo === m} aoTocar={() => setMotivo(m)} />
        ))}
      </Chips>
      {motivo === 'Outro' ? <Campo rotulo="Qual o motivo?" value={outro} onChangeText={setOutro} maxLength={80} /> : null}
      <Campo rotulo="Observação (opcional)" value={observacao} onChangeText={setObservacao} multiline maxLength={500} />
      <Faixa
        tom="info"
        texto={
          p.gestao === 'familia'
            ? `O contrato termina em ${data(fimPrevisto)} (${p.avisoPrevioDias} dias de aviso prévio). Até lá a equipe continua atendendo normalmente. A família é avisada no app. No fim, só a equipe da clínica sai: a família continua fazendo a gestão.`
            : `O contrato termina em ${data(fimPrevisto)} (${p.avisoPrevioDias} dias de aviso prévio). Até lá a equipe continua cuidando normalmente. A família é avisada no app e o familiar responsável escolhe como continuar: plano próprio, Gratuito ou outra clínica.`
        }
      />
    </Gaveta>
  );
}

type Passo = { titulo: string; detalhe: string; estado: 'feito' | 'agora' | 'depois' };

export function AndamentoDaRescisao({ p }: { p: PacienteDetalhado }) {
  const c = useCores();
  const r = p.rescisao;
  if (!r) return null;
  const encerrado = p.estado === 'encerrado';
  const familia = r.familiares === 1 ? '1 familiar' : `${r.familiares} familiares`;
  const passos: Passo[] = [
    {
      titulo: r.lado === 'clinica' ? 'Rescisão pedida pela clínica' : 'Rescisão pedida pela família',
      detalhe: [r.por, data(r.pedidoEm), r.motivo].filter(Boolean).join(' · '),
      estado: 'feito',
    },
    { titulo: 'Família avisada no app', detalhe: `${familia} · ${data(r.pedidoEm)}`, estado: 'feito' },
    p.gestao === 'familia'
      ? {
          titulo: 'A família continua como está',
          detalhe: 'Gestão pela família: não há caminho a escolher; no fim só a equipe da clínica sai',
          estado: encerrado ? 'feito' : 'depois',
        }
      : r.caminho
      ? { titulo: `${r.confirmadoPor ?? 'O familiar responsável'} escolheu como continuar`, detalhe: `${NOMES_CAMINHO[r.caminho]} · ${data(r.confirmadoEm)}`, estado: 'feito' }
      : encerrado
        ? { titulo: 'Ninguém escolheu como continuar', detalhe: 'O familiar responsável virou titular no Gratuito; a pessoa fica só leitura até ele confirmar no app', estado: 'feito' }
        : {
            titulo: 'Familiar responsável escolhe como continuar',
            detalhe: `Aguardando ${p.familiar?.nome ?? 'o familiar responsável'} · lembretes 7 e 1 dia antes do fim${r.lembrete7Em ? ` (7 dias: enviado ${data(r.lembrete7Em)})` : ''}`,
            estado: 'agora',
          },
    {
      titulo: encerrado ? 'Contrato encerrado' : 'Fim do contrato',
      detalhe: encerrado ? `${data(p.fimEm)} · a equipe da clínica deixou de ver a paciente no app` : `${data(p.encerraEm)} · a equipe da clínica deixa de ver o paciente`,
      estado: encerrado ? 'feito' : 'depois',
    },
  ];
  return (
    <Cartao titulo={encerrado ? 'Como terminou' : 'Andamento da rescisão'} gap={esp[2]}>
      {r.observacao ? (
        <Texto suave pequeno>
          Observação: {r.observacao}
        </Texto>
      ) : null}
      {passos.map((x) => (
        <View key={x.titulo} style={{ flexDirection: 'row', gap: esp[3], paddingVertical: esp[1] }}>
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              marginTop: 5,
              borderWidth: 2,
              borderColor: x.estado === 'feito' ? c.sucesso : x.estado === 'agora' ? c.atencao : c.borda,
              backgroundColor: x.estado === 'feito' ? c.sucesso : c.superficie,
            }}
          />
          <View style={{ flex: 1 }}>
            <Texto peso="forte">{x.titulo}</Texto>
            <Texto suave pequeno>
              {x.detalhe}
            </Texto>
          </View>
        </View>
      ))}
    </Cartao>
  );
}

/** As ações da rescisão no cartão "Ações" (administrativo). */
export function AcoesDaRescisao({ p, aoMudar }: { p: PacienteDetalhado; aoMudar: () => Promise<void> }) {
  const avisar = useAvisos();
  const [pedindo, setPedindo] = useState(false);
  const [desistindo, setDesistindo] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  if (p.estado === 'ativo') {
    return (
      <>
        <Texto suave pequeno>
          {p.gestao === 'familia'
            ? `O contrato termina depois do aviso prévio (${p.avisoPrevioDias} dias). Até lá, nada muda: a equipe continua atendendo. A família é avisada no app e, no fim, só a equipe da clínica sai.`
            : `O contrato termina depois do aviso prévio (${p.avisoPrevioDias} dias). Até lá, nada muda: a equipe continua cuidando. A família é avisada no app e escolhe como continuar.`}
        </Texto>
        <Botao titulo="Pedir rescisão" variante="perigo" largo onPress={() => setPedindo(true)} />
        {pedindo ? (
          <GavetaPedirRescisao
            p={p}
            aoFechar={() => setPedindo(false)}
            aoPedir={() => {
              setPedindo(false);
              void aoMudar();
            }}
          />
        ) : null}
      </>
    );
  }
  if (p.estado === 'em_aviso') {
    if (!p.rescisao?.podeDesistir) {
      return (
        <Texto suave>
          {p.rescisao?.lado === 'familia'
            ? p.gestao === 'familia'
              ? 'A rescisão foi pedida pela família. Só a família (titular ou familiar responsável) pode desistir, pelo app.'
              : 'A rescisão foi pedida pela família. Só o familiar responsável pode desistir, pelo app.'
            : 'Só o responsável administrativo que representa a clínica pode desistir.'}
        </Texto>
      );
    }
    return !desistindo ? (
      <>
        <Botao titulo="Desistir da rescisão" variante="secundario" largo onPress={() => setDesistindo(true)} />
        <Texto suave pequeno>
          Só quem pediu desiste, até o fim do aviso prévio.
        </Texto>
      </>
    ) : (
      <Faixa tom="atencao" texto="O contrato continua como antes, sem data para terminar. A família é avisada no app.">
        <View style={{ flexDirection: 'row', gap: esp[2] }}>
          <Botao titulo="Voltar" variante="secundario" pequeno onPress={() => setDesistindo(false)} />
          <Botao
            titulo="Desistir da rescisão"
            pequeno
            ocupado={ocupado}
            onPress={() => {
              setOcupado(true);
              void desistirRescisao(p.contrato)
                .then(
                  () => {
                    avisar('Rescisão desfeita. O contrato continua.');
                    setDesistindo(false);
                    return aoMudar();
                  },
                  (e: unknown) => avisar(e instanceof Error ? e.message : String(e), 'erro')
                )
                .finally(() => setOcupado(false));
            }}
          />
        </View>
      </Faixa>
    );
  }
  return null;
}
