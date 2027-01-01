/**
 * financeiro.tsx — menu Financeiro (só o administrativo, 23/12/2026): faturas,
 * pagamento, notas fiscais e preços combinados. É só consulta: valores, descontos
 * e notas são cuidados pela Nexxiva, no Console.
 *
 * Fatura em revisão não aparece: ela chega aqui depois de aprovada pela Nexxiva.
 * O mês atual aparece como previsão: o que já foi contado mais os dias que faltam,
 * com os pacientes de hoje.
 */
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao, Indicador } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { DuasColunas, Pagina } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import { dataCurta, type MinhaClinica } from '@/servidor/clinica';
import { numeroDoContrato } from '@/servidor/contratos';
import {
  financeiroDaClinica,
  mesAtualDaClinica,
  mesCurto,
  NOMES_FATURA,
  NOMES_FORMA,
  porcento,
  previstoPorFaixa,
  reais,
  type Condicoes,
  type Faixa as FaixaDePreco,
  type Fatura,
  type Financeiro,
  type MesAtual,
  type Nota,
  type Reajuste,
  type SituacaoDaFatura,
  type Trecho,
} from '@/servidor/financeiro';
import { quadroPorContrato, type FaixaDoQuadro, type ParcialDoQuadro, type Periodo } from '@/servidor/previsto-por-contrato';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp, type Tom } from '@/tema/tokens';

const TOM: Record<SituacaoDaFatura, Tom> = {
  preparando: 'neutra',
  aberta: 'info',
  vencida: 'perigo',
  paga: 'sucesso',
  estornada: 'atencao',
  contestada: 'atencao',
  sem_cobranca: 'neutra',
};
const pagavel = (f: Fatura) => f.situacao === 'aberta' || f.situacao === 'vencida';
const pacientes = (n: number) => `${n} ${n === 1 ? 'paciente' : 'pacientes'}`;
const nomeDaFaixa = (de: number, ate: number | null) => (ate === null ? `${de} ou mais pacientes` : `${de} a ${ate} pacientes`);
const abrir = (url: string | null) => {
  if (url) void Linking.openURL(url);
};

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: esp[3] }}>
      <View style={{ flex: 1 }}>
        <Texto peso={forte ? 'forte' : undefined}>{rotulo}</Texto>
      </View>
      <Texto peso={forte ? 'forte' : 'medio'}>{valor}</Texto>
    </View>
  );
}

function LinhasDosTrechos({ trechos, diasNoMes }: { trechos: Trecho[]; diasNoMes: number }) {
  return trechos.map((t) => (
    <Linha
      key={t.de}
      rotulo={`${t.de === t.ate ? dataCurta(t.de).slice(0, 5) : `${dataCurta(t.de).slice(0, 5)} a ${dataCurta(t.ate).slice(0, 5)}`} · ${pacientes(t.pacientes)}${t.piloto ? ' · piloto' : ''}`}
      valor={t.piloto ? 'sem valor' : reais((t.centavos * t.dias) / diasNoMes)}
    />
  ));
}

const diaMes = (dia: string) => dataCurta(dia).slice(0, 5);

/** "01/12 a 27/12", "05/12 a 10/12 e 20/12 a 31/12", "27/12". */
function textoDosPeriodos(periodos: Periodo[]): string {
  const partes = periodos.map((p) => (p.de === p.ate ? diaMes(p.de) : `${diaMes(p.de)} a ${diaMes(p.ate)}`));
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}` : (partes[0] ?? '');
}

/** "Contrato Nº 0013 · Maria Souza" (ou "Contratos Nº 0003 e Nº 0013 · ..."). */
function rotuloDoParcial(p: ParcialDoQuadro): string {
  const contratos = p.contratos.map(numeroDoContrato);
  const contrato =
    contratos.length === 0 ? '' : contratos.length === 1 ? `Contrato ${contratos[0]}` : `Contratos ${contratos.slice(0, -1).join(', ')} e ${contratos[contratos.length - 1]}`;
  return [contrato, p.nome ?? 'Paciente sem cadastro'].filter(Boolean).join(' · ');
}

const LARGURAS = [0, 84, 64, 92];

/** Uma linha do quadro: rótulo (uma ou duas linhas) e as três colunas de números. */
function LinhaDoQuadro({ rotulo, detalhe, celulas, cabecalho, recuo }: { rotulo: string; detalhe?: string; celulas: [string, string, string]; cabecalho?: boolean; recuo?: boolean }) {
  const c = useCores();
  return (
    <View role="row" style={{ flexDirection: 'row', alignItems: cabecalho ? 'flex-end' : 'center', gap: esp[2] }}>
      <View
        role={cabecalho ? 'columnheader' : 'cell'}
        style={[{ flex: 1, gap: 2 }, recuo ? { paddingLeft: esp[3], borderLeftWidth: 2, borderLeftColor: c.borda } : null]}>
        <Texto pequeno peso={cabecalho ? 'forte' : undefined}>
          {rotulo}
        </Texto>
        {detalhe ? (
          <Texto pequeno suave>
            {detalhe}
          </Texto>
        ) : null}
      </View>
      {celulas.map((t, i) => (
        <View key={i} role={cabecalho ? 'columnheader' : 'cell'} style={{ width: LARGURAS[i + 1] }}>
          <Texto pequeno peso={cabecalho ? 'forte' : i === 0 ? 'medio' : undefined} estilo={{ textAlign: 'right' }}>
            {t}
          </Texto>
        </View>
      ))}
    </View>
  );
}

/**
 * O previsto do mês aberto por faixa, sem fração de paciente: quem contou o mês
 * todo em número inteiro e cada contrato parcial numa linha própria, com os dias.
 */
function QuadroPorContrato({ m, quadro }: { m: MesAtual; quadro: FaixaDoQuadro[] }) {
  const c = useCores();
  return (
    <View style={{ gap: esp[2] }}>
      <View role="table" aria-label="Cálculo por faixa de preço" style={{ gap: esp[3] }}>
        <LinhaDoQuadro rotulo="Preços combinados" celulas={['Vl. por paciente', 'Qt. pacientes', 'Vl. total']} cabecalho />
        {quadro.map((f) => (
          <View key={f.de} style={{ gap: esp[2] }}>
            <LinhaDoQuadro
              rotulo={nomeDaFaixa(f.de, f.ate)}
              celulas={[reais(f.preco), f.inteiros > 0 ? String(f.inteiros) : '', f.inteiros > 0 ? reais(f.centavosInteiros) : '']}
            />
            {f.parciais.map((p, i) => (
              <LinhaDoQuadro
                key={i}
                recuo
                rotulo={rotuloDoParcial(p)}
                detalhe={`${textoDosPeriodos(p.periodos)} · ${p.dias} de ${m.diasNoMes} dias`}
                celulas={[reais(f.preco), '1', reais(p.centavos)]}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={{ alignSelf: 'flex-end', borderTopWidth: 2, borderTopColor: c.destaque, paddingTop: esp[2] }}>
        <Texto pequeno peso="forte" estilo={{ textAlign: 'right' }}>
          {reais(m.previsto)}
        </Texto>
      </View>
    </View>
  );
}

/** Quadro antigo, com a média de pacientes: só quando o quadro por contrato não dá (banco sem a migração 20270320120000). */
function QuadroPorFaixa({ m, faixas }: { m: MesAtual; faixas: FaixaDePreco[] }) {
  const c = useCores();
  const linhas = previstoPorFaixa(m, faixas);
  if (!linhas) {
    return m.soPiloto || faixas.length === 0 ? null : (
      <Texto suave pequeno>
        Os preços combinados mudaram neste mês. Por isso o cálculo por faixa não aparece.
      </Texto>
    );
  }
  const media = linhas.some((l) => !Number.isInteger(l.pacientes));
  const linha = (chave: string, celulas: [string, string, string, string], cabecalho?: boolean) => (
    <View key={chave} role="row" style={{ flexDirection: 'row', alignItems: cabecalho ? 'flex-end' : 'center', gap: esp[2] }}>
      {celulas.map((t, i) => (
        <View key={i} role={cabecalho ? 'columnheader' : 'cell'} style={i === 0 ? { flex: 1 } : { width: [0, 72, 60, 82][i] }}>
          <Texto pequeno peso={cabecalho ? 'forte' : i === 1 ? 'medio' : undefined} estilo={i === 0 ? undefined : { textAlign: 'right' }}>
            {t}
          </Texto>
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ gap: esp[2] }}>
      <View role="table" aria-label="Cálculo por faixa de preço" style={{ gap: esp[2] }}>
        {linha('titulo', ['Preços combinados', 'Vl. por paciente', 'Qt. pacientes', 'Vl. total'], true)}
        {linhas.map((l) => linha(String(l.de), [nomeDaFaixa(l.de, l.ate), reais(l.preco), l.pacientes.toLocaleString('pt-BR', { maximumFractionDigits: 2 }), reais(l.centavos)]))}
      </View>
      <View style={{ alignSelf: 'flex-end', borderTopWidth: 2, borderTopColor: c.destaque, paddingTop: esp[2] }}>
        <Texto pequeno peso="forte" estilo={{ textAlign: 'right' }}>
          {reais(m.previsto)}
        </Texto>
      </View>
      {media ? (
        <Texto suave pequeno>
          A quantidade de pacientes é a média do mês, porque ela mudou ou houve dias sem cobrança.
        </Texto>
      ) : null}
    </View>
  );
}

function DetalheDoMes({ m, faixas }: { m: MesAtual; faixas: FaixaDePreco[] }) {
  const quadro = m.soPiloto ? null : quadroPorContrato(m, faixas);
  return (
    <View style={{ gap: esp[5] }}>
      <Texto suave>É uma estimativa. O valor muda se entrar ou sair paciente. Descontos e acréscimos só entram na fatura, que fecha no começo do mês que vem.</Texto>
      {m.passados.length > 0 ? (
        <View style={{ gap: esp[2] }}>
          <Texto peso="forte">Até ontem</Texto>
          <LinhasDosTrechos trechos={m.passados} diasNoMes={m.diasNoMes} />
          <Linha rotulo="Subtotal" valor={reais(m.ateOntem)} />
        </View>
      ) : null}
      <View style={{ gap: esp[2] }}>
        <Texto peso="forte">De hoje até o fim do mês (previsão)</Texto>
        <LinhasDosTrechos trechos={m.restantes} diasNoMes={m.diasNoMes} />
      </View>
      <Linha rotulo="Previsto no mês" valor={reais(m.previsto)} forte />
      {quadro ? (
        <QuadroPorContrato m={m} quadro={quadro} />
      ) : (
        <>
          <Texto suave pequeno>
            Cada dia vale a mensalidade daquela quantidade de pacientes dividida por {m.diasNoMes}.
          </Texto>
          <QuadroPorFaixa m={m} faixas={faixas} />
        </>
      )}
    </View>
  );
}

function EtiquetaDaNota({ nota, situacao }: { nota: Nota | null; situacao: SituacaoDaFatura }) {
  if (situacao === 'sem_cobranca') return <Texto suave>—</Texto>;
  if (!nota) return <Texto suave>Ainda não emitida</Texto>;
  if (nota.situacao === 'emitida') return <Etiqueta texto={nota.numero ? `Nº ${nota.numero}` : 'Emitida'} tom="sucesso" />;
  return <Etiqueta texto={nota.situacao === 'cancelando' ? 'Em cancelamento' : 'Em emissão'} tom="neutra" />;
}

function DetalheDaFatura({ f }: { f: Fatura }) {
  return (
    <View style={{ gap: esp[5] }}>
      <View style={{ gap: esp[2], alignItems: 'flex-start' }}>
        <Etiqueta texto={NOMES_FATURA[f.situacao]} tom={TOM[f.situacao]} />
        {f.situacao === 'paga' ? (
          <Texto>
            {reais(f.pagoCentavos ?? f.total)} em {dataCurta(f.pagoEm)}
            {f.forma ? `, por ${NOMES_FORMA[f.forma] ?? f.forma}` : ''}.
          </Texto>
        ) : null}
        {f.situacao === 'preparando' ? <Texto suave>A fatura está pronta e a cobrança será enviada em breve.</Texto> : null}
        {f.situacao === 'sem_cobranca' ? <Texto suave>Este mês não tem valor a pagar.</Texto> : null}
        {f.situacao === 'estornada' || f.situacao === 'contestada' ? <Texto suave>Fale com o Suporte Nexxiva sobre este pagamento.</Texto> : null}
        {pagavel(f) ? (
          <>
            <Texto suave>
              {f.situacao === 'vencida' ? `Venceu em ${dataCurta(f.vencimento)}. O valor com multa e juros aparece na página de pagamento.` : `Vence em ${dataCurta(f.vencimento)}.`} Aceita boleto{f.cartao ? ', Pix e cartão de crédito' : ' e Pix'}.
            </Texto>
            <Botao titulo="Pagar" onPress={() => abrir(f.link)} />
          </>
        ) : null}
        {f.situacao === 'paga' && f.link ? <Botao titulo="Ver o pagamento" variante="secundario" pequeno onPress={() => abrir(f.link)} /> : null}
      </View>

      {f.situacao !== 'sem_cobranca' ? (
        <View style={{ gap: esp[2], alignItems: 'flex-start' }}>
          <Texto peso="forte">Nota fiscal</Texto>
          <EtiquetaDaNota nota={f.nota} situacao={f.situacao} />
          {f.nota?.situacao === 'emitida' ? (
            <>
              <Texto suave>Emitida em {dataCurta(f.nota.data)}.</Texto>
              {f.nota.pdf ? <Botao titulo="Abrir a nota (PDF)" icone="arquivo" variante="secundario" pequeno onPress={() => abrir(f.nota?.pdf ?? null)} /> : <Texto suave>O PDF ainda não está disponível. Se precisar dele, fale com o Suporte Nexxiva.</Texto>}
              {f.nota.xml ? <Botao titulo="Abrir o XML" icone="arquivo" variante="discreto" pequeno onPress={() => abrir(f.nota?.xml ?? null)} /> : null}
            </>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: esp[2] }}>
        <Texto peso="forte">Como o valor foi formado</Texto>
        <LinhasDosTrechos trechos={f.trechos} diasNoMes={f.diasNoMes} />
        <Linha rotulo="Mensalidade" valor={reais(f.apurado)} />
        {f.acrescimo > 0 ? <Linha rotulo="Acréscimos" valor={`+ ${reais(f.acrescimo)}`} /> : null}
        {f.desconto > 0 ? <Linha rotulo="Descontos" valor={`− ${reais(f.desconto)}`} /> : null}
        <Linha rotulo="Total" valor={reais(f.total)} forte />
        <Texto suave pequeno>
          Cada dia vale a mensalidade daquela quantidade de pacientes dividida por {f.diasNoMes}. O arredondamento é feito só no total.
        </Texto>
        {f.multa !== null && f.mora !== null && f.situacao !== 'sem_cobranca' ? (
          <Texto suave pequeno>
            Em atraso: multa de {porcento(f.multa)} e juros de {porcento(f.mora)} ao dia.
          </Texto>
        ) : null}
      </View>
      <Botao titulo="Dúvida sobre a fatura? Fale com o Suporte" variante="discreto" icone="convite" onPress={() => router.push('/mensagens/suporte' as Href)} />
    </View>
  );
}

const FRASE_DO_REAJUSTE: Record<Reajuste['situacao'], string> = {
  previsto: 'Próximo reajuste previsto',
  marcado: 'Próximo reajuste marcado para',
  atrasado: 'Reajuste previsto desde',
};

function PrecosCombinados({ k, email, reajuste }: { k: Condicoes; email: string | null; reajuste: Reajuste | null }) {
  return (
    <Cartao titulo="Preços combinados">
      {k.piloto ? <Faixa tom="info" texto="A clínica está em piloto: os dias são contados, mas não são cobrados." /> : null}
      <View style={{ gap: esp[2] }}>
        {k.faixas.map((x, i) => {
          const de = (k.faixas[i - 1]?.ate ?? 0) + 1;
          return <Linha key={de} rotulo={nomeDaFaixa(de, x.ate)} valor={reais(x.centavos)} />;
        })}
      </View>
      <Texto suave pequeno>Preço por paciente no mês. Cada faixa vale só para os pacientes dentro dela.</Texto>
      <View style={{ gap: esp[1] }}>
        <Texto>Vencimento: dia {k.diaVencimento}</Texto>
        <Texto>Pagamento: {k.aceitaCartao ? 'boleto, Pix e cartão de crédito' : 'boleto e Pix'}</Texto>
        <Texto>
          Em atraso: multa de {porcento(k.multa)} e juros de {porcento(k.mora)} ao dia
        </Texto>
        <Texto>E-mail da cobrança: {email ?? 'não informado'}</Texto>
        <Texto>Reajuste: pelo IPCA, a cada 12 meses</Texto>
        {reajuste ? (
          <Texto>
            {FRASE_DO_REAJUSTE[reajuste.situacao]}: {dataCurta(reajuste.data)}
          </Texto>
        ) : null}
      </View>
      <Texto suave pequeno>Para mudar algum destes dados, fale com o Suporte Nexxiva.</Texto>
    </Cartao>
  );
}

function TelaFinanceiro({ clinica }: { clinica: MinhaClinica }) {
  const [dados, setDados] = useState<Financeiro | null>(null);
  const [mes, setMes] = useState<MesAtual | null>(null);
  const [verMes, setVerMes] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!clinica.administrativo) return;
    try {
      const [financeiro, atual] = await Promise.all([financeiroDaClinica(clinica.id), mesAtualDaClinica(clinica.id)]);
      setDados(financeiro);
      setMes(atual);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [clinica.id, clinica.administrativo]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  if (!clinica.administrativo) {
    return (
      <Pagina titulo="Financeiro">
        <Cartao>
          <EstadoVazio icone="dinheiro" titulo="Só o responsável administrativo vê o financeiro" />
        </Cartao>
      </Pagina>
    );
  }

  const faturas = dados?.faturas ?? [];
  const abertas = faturas.filter(pagavel);
  const vencidas = abertas.filter((f) => f.situacao === 'vencida');
  const proxima = abertas.filter((f) => f.situacao === 'aberta').sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  const detalhe = faturas.find((f) => f.id === aberta) ?? null;

  return (
    <Pagina titulo="Financeiro" subtitulo="Faturas, pagamentos e notas fiscais da clínica com a Nexxiva.">
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {vencidas.length > 0 ? <Faixa tom="perigo" texto={vencidas.length === 1 ? `A fatura de ${mesCurto(vencidas[0].competencia)} está vencida.` : `Há ${vencidas.length} faturas vencidas.`} /> : null}
      {dados === null ? (
        erro ? null : (
          <Cartao>
            <Esqueleto linhas={5} />
          </Cartao>
        )
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3] }}>
            {mes ? (
              <Indicador
                rotulo={`Previsto em ${mesCurto(mes.competencia)}`}
                valor={mes.soPiloto ? 'Piloto' : reais(mes.previsto)}
                detalhe={mes.soPiloto ? 'mês sem cobrança' : `${reais(mes.ateOntem)} até ontem · ver como foi calculado`}
                icone="relogio"
                onPress={() => setVerMes(true)}
              />
            ) : null}
            <Indicador
              rotulo="Em aberto"
              valor={reais(abertas.reduce((s, f) => s + f.total, 0))}
              detalhe={abertas.length === 0 ? 'nada a pagar' : `${abertas.length} ${abertas.length === 1 ? 'fatura' : 'faturas'}, sem multa e juros`}
              icone="dinheiro"
              tom={vencidas.length > 0 ? 'perigo' : undefined}
            />
            <Indicador rotulo="Próximo vencimento" valor={proxima ? dataCurta(proxima.vencimento) : '—'} detalhe={proxima ? `${reais(proxima.total)}, de ${mesCurto(proxima.competencia)}` : undefined} icone="calendario" />
          </View>
          <DuasColunas
            principal={
              <Cartao semRespiro gap={0}>
                {faturas.length === 0 ? (
                  <EstadoVazio icone="dinheiro" titulo="Nenhuma fatura ainda" texto="A fatura de cada mês aparece aqui no começo do mês seguinte, depois da conferência da Nexxiva." />
                ) : (
                  <Tabela
                    colunas={[
                      { titulo: 'Mês', peso: 1, celula: (f) => <Texto peso="forte">{mesCurto(f.competencia)}</Texto> },
                      { titulo: 'Valor', peso: 1.4, celula: (f) => <Texto peso="medio">{reais(f.total)}</Texto> },
                      { titulo: 'Vencimento', peso: 1.2, prioridade: 2, celula: (f) => <Texto>{f.situacao === 'sem_cobranca' ? '—' : dataCurta(f.vencimento)}</Texto> },
                      { titulo: 'Situação', peso: 1.4, celula: (f) => <Etiqueta texto={NOMES_FATURA[f.situacao]} tom={TOM[f.situacao]} /> },
                      { titulo: 'Nota fiscal', peso: 1.6, prioridade: 2, celula: (f) => <EtiquetaDaNota nota={f.nota} situacao={f.situacao} /> },
                    ]}
                    linhas={faturas}
                    chave={(f) => f.id}
                    aoEscolher={(f) => setAberta(f.id)}
                    selecionada={aberta}
                  />
                )}
              </Cartao>
            }
            lateral={dados.condicoes ? <PrecosCombinados k={dados.condicoes} email={dados.emailDaCobranca} reajuste={dados.reajuste} /> : null}
          />
        </>
      )}
      <Gaveta largura={620} aberta={verMes && !!mes} titulo={mes ? `Previsão de ${mesCurto(mes.competencia)}` : ''} subtitulo={mes ? (mes.soPiloto ? 'piloto, sem cobrança' : reais(mes.previsto)) : undefined} aoFechar={() => setVerMes(false)}>
        {mes ? <DetalheDoMes m={mes} faixas={dados?.condicoes?.faixas ?? []} /> : null}
      </Gaveta>
      <Gaveta aberta={!!detalhe} titulo={detalhe ? `Fatura de ${mesCurto(detalhe.competencia)}` : ''} subtitulo={detalhe ? reais(detalhe.total) : undefined} aoFechar={() => setAberta(null)}>
        {detalhe ? <DetalheDaFatura f={detalhe} /> : null}
      </Gaveta>
    </Pagina>
  );
}

export default function PaginaFinanceiro() {
  return <ComClinica>{(clinica) => <TelaFinanceiro clinica={clinica} />}</ComClinica>;
}
