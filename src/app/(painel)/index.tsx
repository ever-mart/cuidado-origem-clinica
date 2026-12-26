/**
 * index.tsx — Início: a central de pendências da clínica.
 *
 * - Ainda sem clínica: convites recebidos.
 * - Mais de uma clínica: escolher qual usar.
 * - Clínica escolhida: números do dia (cada cartão abre o detalhe; convites e
 *   documentos só quando há algum), o que precisa de atenção (só quando há
 *   item), "Plantões não encerrados" (25/12/2026, só quando há algum), "Plantões
 *   não iniciados" e "De plantão agora". A validação da
 *   clínica foi para a tela Clínica (18/12/2026).
 * - Card "Eficiência da clínica" (etapa 4 dos relatórios) para técnico,
 *   administrativo e profissional. Novo Início aprovado em 19/12/2026: a
 *   tela usa a largura toda; Eficiência é o primeiro card da faixa de cima,
 *   ao lado de Pacientes ativos e Membros da equipe (o número "De plantão
 *   agora" saiu do topo em 19/12/2026); embaixo, na largura toda,
 *   "Plantões não iniciados" e depois "De plantão agora", as duas em lista. Tudo quebra de linha em vez de rolar para o lado.
 * - Profissional Responsável: os indicadores de todos os pacientes dele
 *   (componentes/inicio/painel-do-profissional.tsx, aprovado em 09/12/2026).
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { ConvitesRecebidos } from '@/componentes/convites-recebidos';
import { CartaoEficienciaDaClinica } from '@/componentes/eficiencia/cartao-da-clinica';
import { PainelDoProfissional } from '@/componentes/inicio/painel-do-profissional';
import { CartaoDePlantaoAgora, CartaoPlantoesNaoIniciados, usePlantoesAgora } from '@/componentes/inicio/plantoes-agora';
import { CartaoPlantoesNaoEncerrados, usePlantoesNaoEncerrados } from '@/componentes/inicio/plantoes-nao-encerrados';
import { TOM_DA_SITUACAO } from '@/componentes/clinica/validacao';
import { Faixa } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import type { NomeDoIcone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Pendencia } from '@/componentes/ui/pendencia';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { useContratosAoVivo } from '@/servidor/ao-vivo';
import {
  dadosDaClinica,
  dataCurta,
  equipeDaClinica,
  NOMES_DOCUMENTO,
  NOMES_FUNCAO,
  NOMES_SITUACAO,
  type ConviteDaClinica,
  type DadosDaClinica,
  type MinhaClinica,
} from '@/servidor/clinica';
import { contratosSemTurno, listarPacientes, nomeDoPaciente, type Paciente } from '@/servidor/pacientes';
import { useSessao } from '@/sessao/sessao';
import { useCores } from '@/tema/tema';
import { esp, type Tom } from '@/tema/tokens';

function saudacao(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

function hojePorExtenso(): string {
  const t = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const diasAte = (iso: string) => Math.ceil((new Date(`${iso.slice(0, 10)}T23:59:59`).getTime() - Date.now()) / 86_400_000);

type ItemPendente = { tom: Tom; icone: NomeDoIcone; titulo: string; detalhe: string; acao?: { titulo: string; ir: () => void } };

/** O que precisa de atenção, do mais grave para o menos grave. */
function montarPendencias(clinica: MinhaClinica, dados: DadosDaClinica | null, convites: ConviteDaClinica[], pacientes: Paciente[], semTurno: string[]): ItemPendente[] {
  const itens: ItemPendente[] = [];
  for (const p of pacientes.filter((x) => semTurno.includes(x.contrato)))
    itens.push({
      tom: 'perigo',
      icone: 'relogio',
      titulo: `${nomeDoPaciente(p)}: paciente com cuidador e sem turnos`,
      detalhe: 'Sem turno, o cuidador não consegue abrir o plantão nem registrar os cuidados. Cadastre os turnos no Plano de cuidados.',
      acao: { titulo: 'Abrir', ir: () => router.push({ pathname: '/pacientes/[contrato]', params: { contrato: p.contrato, aba: 'plano' } }) },
    });
  const irPaciente = (p: Paciente) => () => router.push({ pathname: '/pacientes/[contrato]', params: { contrato: p.contrato } });
  for (const p of pacientes) {
    if (p.estado === 'aguardando_familiar' && p.familiar && ['recusado', 'vencido', 'cancelado'].includes(p.familiar.situacao))
      itens.push({ tom: 'atencao', icone: 'paciente', titulo: `${nomeDoPaciente(p)}: o familiar indicado não aceitou`, detalhe: `${p.familiar.nome} · ${p.familiar.situacao === 'recusado' ? 'recusou o convite' : 'o convite venceu'}. Convide de novo ou indique outra pessoa.`, acao: clinica.administrativo ? { titulo: 'Abrir', ir: irPaciente(p) } : undefined });
    else if (p.estado === 'aguardando_familiar')
      itens.push({ tom: 'info', icone: 'relogio', titulo: `${nomeDoPaciente(p)}: aguardando o familiar indicado`, detalhe: `O contrato começa quando ${p.familiar?.nome ?? 'o familiar'} aceitar o convite no app.`, acao: { titulo: 'Abrir', ir: irPaciente(p) } });
    else if (p.estado === 'em_aviso' && p.rescisao?.lado === 'familia')
      itens.push({ tom: 'atencao', icone: 'alerta', titulo: `${nomeDoPaciente(p)}: a família pediu a rescisão`, detalhe: `O contrato termina em ${dataCurta(p.encerraEm)} (${diasAte(p.encerraEm ?? '')} dias). A equipe continua cuidando até lá.`, acao: { titulo: 'Abrir', ir: irPaciente(p) } });
    else if (p.estado === 'em_aviso')
      itens.push({ tom: 'info', icone: 'relogio', titulo: `${nomeDoPaciente(p)}: em aviso prévio`, detalhe: `O contrato termina em ${dataCurta(p.encerraEm)} (${diasAte(p.encerraEm ?? '')} dias).${p.rescisao?.caminho ? '' : ' O familiar indicado ainda não escolheu como continuar.'}`, acao: { titulo: 'Abrir', ir: irPaciente(p) } });
    else if (p.estado === 'aguardando_titular')
      itens.push({ tom: 'info', icone: 'relogio', titulo: `${nomeDoPaciente(p)}: aguardando o titular`, detalhe: 'O pedido de contrato está no app do titular da família.', acao: { titulo: 'Abrir', ir: irPaciente(p) } });
  }
  const irClinica = { titulo: 'Abrir', ir: () => router.navigate('/clinica') };
  if (dados) {
    for (const d of dados.documentos) {
      const ultimoDoTipo = dados.documentos.find((x) => x.tipo === d.tipo) === d;
      if (!ultimoDoTipo) continue;
      if (d.recusadoMotivo) itens.push({ tom: 'perigo', icone: 'arquivo', titulo: `${NOMES_DOCUMENTO[d.tipo]} recusado`, detalhe: `Motivo: ${d.recusadoMotivo}. Envie o documento corrigido.`, acao: { titulo: 'Enviar de novo', ir: irClinica.ir } });
      else if (d.validoAte && diasAte(d.validoAte) < 0) itens.push({ tom: 'perigo', icone: 'arquivo', titulo: `${NOMES_DOCUMENTO[d.tipo]} vencido`, detalhe: `Venceu em ${dataCurta(d.validoAte)}. Envie o documento renovado.`, acao: { titulo: 'Enviar documento', ir: irClinica.ir } });
      else if (d.validoAte && diasAte(d.validoAte) <= 30) itens.push({ tom: 'atencao', icone: 'arquivo', titulo: `${NOMES_DOCUMENTO[d.tipo]} vence em ${diasAte(d.validoAte)} dias`, detalhe: 'Envie o documento renovado para a Nexxiva conferir.', acao: { titulo: 'Enviar documento', ir: irClinica.ir } });
      else if (!d.conferidoEm) itens.push({ tom: 'info', icone: 'relogio', titulo: `${NOMES_DOCUMENTO[d.tipo]} em conferência`, detalhe: 'A Nexxiva está conferindo. Você não precisa fazer nada agora.' });
    }
    if (clinica.situacao !== 'ativa') {
      if (dados.pendencias.includes('alvara_sanitario') && !dados.documentos.some((d) => d.tipo === 'alvara_sanitario'))
        itens.push({ tom: 'atencao', icone: 'enviar', titulo: 'Enviar o alvará sanitário', detalhe: 'Necessário para a Nexxiva ativar a clínica.', acao: { titulo: 'Enviar', ir: irClinica.ir } });
      if (dados.pendencias.includes('registro_conselho_rt') && !dados.documentos.some((d) => d.tipo === 'registro_conselho_rt'))
        itens.push({ tom: 'atencao', icone: 'enviar', titulo: 'Enviar o registro do responsável técnico', detalhe: 'Necessário para a Nexxiva ativar a clínica.', acao: { titulo: 'Enviar', ir: irClinica.ir } });
      for (const p of dados.pendencias.filter((x) => ['cnes', 'tecnico', 'administrativo'].includes(x)))
        itens.push({ tom: 'info', icone: 'relogio', titulo: p === 'cnes' ? 'CNES não informado' : `Falta o ${NOMES_FUNCAO[p]?.toLowerCase()}`, detalhe: 'A Nexxiva cuida disso. Fale com contato@nexxiva.com.br se estiver demorando.' });
    }
  }
  if (clinica.administrativo) {
    const vencendo = convites.filter((v) => diasAte(v.expiraEm) <= 3);
    if (vencendo.length > 0)
      itens.push({ tom: 'atencao', icone: 'convite', titulo: vencendo.length === 1 ? '1 convite vence em até 3 dias' : `${vencendo.length} convites vencem em até 3 dias`, detalhe: vencendo.map((v) => v.rotulo).join(', '), acao: { titulo: 'Ver equipe', ir: () => router.navigate('/equipe') } });
  }
  const peso: Record<Tom, number> = { perigo: 0, atencao: 1, info: 2, sucesso: 3, neutra: 4 };
  return itens.sort((a, b) => peso[a.tom] - peso[b.tom]);
}

function Separador() {
  const c = useCores();
  return <View accessibilityRole="none" style={{ height: 1, backgroundColor: c.borda, marginBottom: esp[2] }} />;
}

function InicioDaClinica({ clinica }: { clinica: MinhaClinica }) {
  const { nome, sessao } = useSessao();
  const responsavel = clinica.tecnico || clinica.administrativo;
  const profissional = clinica.profissional;
  const eu = sessao?.user.id ?? '';
  const [pacientesCarregados, setPacientesCarregados] = useState(false);
  const [dados, setDados] = useState<DadosDaClinica | null>(null);
  const [convites, setConvites] = useState<ConviteDaClinica[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [semTurno, setSemTurno] = useState<string[]>([]);
  const [membrosAtivos, setMembrosAtivos] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // O profissional (que não é técnico nem administrativo) só precisa da lista de pacientes.
  const buscarDoProfissional = useCallback(() => {
    if (responsavel || !profissional) return;
    let vivo = true;
    listarPacientes(clinica.id).then(
      (ps) => vivo && (setPacientes(ps), setPacientesCarregados(true)),
      (e: unknown) => vivo && setErro(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [clinica.id, responsavel, profissional]);
  useFocusEffect(buscarDoProfissional);

  const buscarDoResponsavel = useCallback(() => {
    if (!responsavel) return;
    let vivo = true;
    Promise.all([dadosDaClinica(clinica.id), equipeDaClinica(clinica.id), listarPacientes(clinica.id), contratosSemTurno(clinica.id)]).then(
      ([d, e, ps, st]) => {
        setPacientes(ps);
        setPacientesCarregados(true);
        if (!vivo) return;
        setDados(d);
        setSemTurno(st);
        setConvites(e.convites);
        setMembrosAtivos(e.membros.filter((m) => !m.desligadoEm).length);
        setErro(null);
      },
      (e: unknown) => vivo && setErro(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [clinica.id, responsavel]);
  useFocusEffect(buscarDoResponsavel);

  // Um contrato ou convite da família mudou (o familiar aceitou no app, por exemplo): atualiza sozinho.
  useContratosAoVivo(() => {
    buscarDoProfissional();
    buscarDoResponsavel();
  });

  const primeiroNome = nome?.split(' ')[0];
  const pendencias = responsavel ? montarPendencias(clinica, dados, convites, pacientes, semTurno) : [];
  const contratosAtivos = useMemo(() => pacientes.filter((p) => p.estado === 'ativo' || p.estado === 'em_aviso').map((p) => p.contrato), [pacientes]);
  const documentosEmConferencia = dados?.documentos.filter((d) => !d.conferidoEm && !d.recusadoMotivo).length ?? 0;
  const plantoes = usePlantoesAgora(clinica.id, responsavel ? contratosAtivos : []);
  // Turno terminou e o cuidador não encerrou (25/12/2026): o técnico ou o profissional encerra por ele.
  const naoEncerrados = usePlantoesNaoEncerrados(clinica.id, responsavel || profissional, plantoes?.versao ?? 0);
  const cartaoNaoEncerrados = <CartaoPlantoesNaoEncerrados lista={naoEncerrados.lista} agora={naoEncerrados.agora} aoEncerrar={naoEncerrados.recarregar} />;

  return (
    <Pagina titulo={`${saudacao()}${primeiroNome ? `, ${primeiroNome}` : ''}`} subtitulo={hojePorExtenso()} larga={responsavel}>
      {clinica.situacao === 'suspensa' ? <Faixa tom="perigo" texto="A clínica está suspensa pela Nexxiva. Fale com o suporte: contato@nexxiva.com.br." /> : null}
      {clinica.cobranca === 'somente_leitura' ? (
        <Faixa tom="perigo" texto="Acesso somente leitura por pagamento em atraso: novos cadastros estão bloqueados. Os registros do dia a dia continuam." />
      ) : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}

      {!responsavel ? (
        profissional ? (
          <>
            <CartaoEficienciaDaClinica org={clinica.id} abreRelatorio />
            {cartaoNaoEncerrados}
            {pacientesCarregados ? <PainelDoProfissional pacientes={pacientes} eu={eu} /> : <Esqueleto linhas={8} />}
          </>
        ) : (
          <Cartao>
            <EstadoVazio
              icone="paciente"
              titulo="Seus pacientes"
              texto="Em Pacientes estão as pessoas de que você é da equipe: registros, plano de cuidados e equipe. Os registros do dia a dia continuam no app Cuidado em Dia."
              acao={<Botao titulo="Abrir Pacientes" icone="paciente" onPress={() => router.navigate('/pacientes')} />}
            />
          </Cartao>
        )
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4], alignItems: 'stretch' }}>
            {/* Eficiência é o primeiro card (19/12/2026); some sozinho se a nota não carregar. */}
            <View style={{ flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 300 }}>
              <CartaoEficienciaDaClinica org={clinica.id} abreRelatorio={clinica.tecnico || clinica.profissional} />
            </View>
            <Indicador
              icone="paciente"
              rotulo="Pacientes ativos"
              valor={dados?.pacientesAtivos ?? '—'}
              detalhe="com contrato ativo ou em aviso"
              onPress={() => router.navigate({ pathname: '/pacientes', params: { filtro: 'ativos' } })}
            />
            <Indicador icone="pessoas" rotulo="Membros da equipe" valor={membrosAtivos ?? '—'} detalhe="ativos na clínica" onPress={() => router.navigate('/equipe')} />
            {/* Convites e documentos só aparecem quando há algum (18/12/2026). */}
            {dados && convites.length > 0 ? (
              <Indicador icone="convite" rotulo="Convites em aberto" valor={convites.length} detalhe="aguardando resposta" onPress={() => router.navigate('/equipe')} />
            ) : null}
            {dados && documentosEmConferencia > 0 ? (
              <Indicador
                icone="arquivo"
                rotulo="Documentos em conferência"
                valor={documentosEmConferencia}
                detalhe="pela Nexxiva"
                tom="atencao"
                onPress={() => router.navigate('/clinica')}
              />
            ) : null}
          </View>
          {/* Largura toda: atenção, plantões não iniciados e, embaixo, de plantão agora (19/12/2026). */}
          {/* "Precisa de atenção" só aparece quando tem algum item (18/12/2026). */}
          {!dados ? (
            <Cartao titulo="Precisa de atenção">
              <Esqueleto linhas={4} />
            </Cartao>
          ) : pendencias.length > 0 ? (
            <Cartao titulo="Precisa de atenção" acao={<Texto suave>{pendencias.length === 1 ? '1 item' : `${pendencias.length} itens`}</Texto>} gap={0}>
              {pendencias.map((p, i) => (
                <Pendencia
                  key={p.titulo}
                  primeira={i === 0}
                  tom={p.tom}
                  icone={p.icone}
                  titulo={p.titulo}
                  detalhe={p.detalhe}
                  acao={p.acao ? <Botao titulo={p.acao.titulo} variante="secundario" pequeno onPress={p.acao.ir} /> : undefined}
                />
              ))}
            </Cartao>
          ) : null}
          {cartaoNaoEncerrados}
          {plantoes !== undefined ? <CartaoPlantoesNaoIniciados r={plantoes} /> : null}
          {plantoes !== undefined ? <CartaoDePlantaoAgora r={plantoes} fora={naoEncerrados.lista.map((p) => p.chave)} /> : null}
          {profissional && pacientesCarregados ? (
            <View style={{ gap: esp[3] }}>
              {/* Linha separando os indicadores da clínica dos pacientes do profissional (18/12/2026). */}
              <Separador />
              <Titulo nivel={2}>Seus pacientes como profissional</Titulo>
              <PainelDoProfissional pacientes={pacientes} eu={eu} />
            </View>
          ) : null}
        </>
      )}
    </Pagina>
  );
}

function EscolherClinica({ clinicas }: { clinicas: MinhaClinica[] }) {
  const { escolherClinica } = useSessao();
  return (
    <Pagina titulo="Escolha a clínica" subtitulo="Sua conta faz parte de mais de uma clínica." estreita>
      {clinicas.map((x) => (
        <Cartao key={x.id} onPress={() => escolherClinica(x.id)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
            <Avatar nome={x.nome} tamanho={44} />
            <View style={{ flex: 1, gap: esp[1] }}>
              <Texto peso="forte">{x.nome}</Texto>
              <Texto suave pequeno>
                {(['tecnico', 'administrativo', 'profissional', 'cuidador'] as const)
                  .filter((f) => x[f])
                  .map((f) => NOMES_FUNCAO[f])
                  .join(' · ')}
              </Texto>
            </View>
            <Etiqueta texto={NOMES_SITUACAO[x.situacao]} tom={TOM_DA_SITUACAO[x.situacao]} />
          </View>
        </Cartao>
      ))}
    </Pagina>
  );
}

export default function TelaInicial() {
  const { clinicas, clinica, recarregarClinicas } = useSessao();
  if (clinicas === undefined) {
    return (
      <Pagina>
        <Esqueleto linhas={6} />
      </Pagina>
    );
  }
  if (clinicas.length === 0) {
    return (
      <Pagina titulo="Bem-vindo" subtitulo="Sua conta ainda não faz parte de nenhuma clínica." estreita>
        {/* Um erro de sessão já aparece nos convites logo abaixo (a mesma causa). */}
        <ConvitesRecebidos aoResponder={recarregarClinicas} />
      </Pagina>
    );
  }
  if (!clinica) return <EscolherClinica clinicas={clinicas} />;
  return <InicioDaClinica clinica={clinica} />;
}
