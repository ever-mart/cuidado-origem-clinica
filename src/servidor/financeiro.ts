/**
 * financeiro.ts — faturas, pagamento, notas fiscais e preços combinados da clínica
 * (migração 20270217120000_clinica_ve_faturas_e_notas.sql do Cuidado em Dia, com o
 * próximo reajuste desde 20270404120000_clinica_financeiro_proximo_reajuste.sql) e
 * o valor previsto do mês atual (20270218120000_clinica_mes_atual_previsto.sql,
 * com quem foi contado desde 20270320120000_financeiro_previsao_por_paciente.sql).
 *
 * Só consulta, e só para o responsável administrativo: quem confere é o banco.
 * O pagamento é feito na página do Asaas; nenhum dado de cartão passa por aqui.
 */
import { chamar } from '@/servidor/cliente';
import type { PacienteDoMes } from '@/servidor/previsto-por-contrato';

type Linha = Record<string, unknown>;
const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const https = (v: unknown) => (typeof v === 'string' && v.startsWith('https://') ? v : null);

export type Faixa = { ate: number | null; centavos: number };
export type Condicoes = { faixas: Faixa[]; multa: number; mora: number; diaVencimento: number; aceitaCartao: boolean; piloto: boolean };
export type Nota = { situacao: 'emitida' | 'preparando' | 'cancelando'; numero: string | null; data: string; pdf: string | null; xml: string | null };
export type Trecho = { de: string; ate: string; dias: number; pacientes: number; centavos: number; piloto: boolean };
export type SituacaoDaFatura = 'preparando' | 'aberta' | 'vencida' | 'paga' | 'estornada' | 'contestada' | 'sem_cobranca';

export type Fatura = {
  id: string;
  competencia: string;
  situacao: SituacaoDaFatura;
  vencimento: string;
  trechos: Trecho[];
  diasNoMes: number;
  apurado: number;
  acrescimo: number;
  desconto: number;
  total: number;
  multa: number | null;
  mora: number | null;
  link: string | null;
  cartao: boolean;
  pagoEm: string | null;
  pagoCentavos: number | null;
  forma: string | null;
  nota: Nota | null;
};
/**
 * Mês em andamento: estimativa, sem descontos nem acréscimos. `pacientes` diz
 * quem foi contado e quando (migração 20270320120000); null = banco sem ela.
 */
export type MesAtual = {
  competencia: string;
  ateOntem: number;
  previsto: number;
  diasNoMes: number;
  passados: Trecho[];
  restantes: Trecho[];
  soPiloto: boolean;
  pacientes: PacienteDoMes[] | null;
};
/**
 * Próximo reajuste pelo IPCA (migração 20270404120000). null = banco sem ela ou
 * sem data de início do contrato: a tela mostra só o aviso do IPCA.
 * marcado = a Nexxiva já marcou; atrasado = os 12 meses passaram e ainda não foi aplicado.
 */
export type Reajuste = { data: string; situacao: 'previsto' | 'marcado' | 'atrasado' };
export type Financeiro = { faturas: Fatura[]; condicoes: Condicoes | null; emailDaCobranca: string | null; reajuste: Reajuste | null };

export const NOMES_FATURA: Record<SituacaoDaFatura, string> = {
  preparando: 'Cobrança em preparação',
  aberta: 'A pagar',
  vencida: 'Vencida',
  paga: 'Paga',
  estornada: 'Pagamento devolvido',
  contestada: 'Pagamento contestado',
  sem_cobranca: 'Sem cobrança',
};
export const NOMES_FORMA: Record<string, string> = { BOLETO: 'boleto', PIX: 'Pix', CREDIT_CARD: 'cartão de crédito', DEBIT_CARD: 'cartão de débito' };

export const reais = (centavos: number) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const porcento = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}%`;
/** "2026-11-01" → "11/2026". */
export const mesCurto = (dia: string) => `${dia.slice(5, 7)}/${dia.slice(0, 4)}`;

function situacaoDa(o: Linha, hoje: string): SituacaoDaFatura {
  if (o.estado === 'isenta') return 'sem_cobranca';
  if (o.estado === 'paga') return 'paga';
  if (o.cobranca_situacao === 'estornada') return 'estornada';
  if (o.cobranca_situacao === 'contestada') return 'contestada';
  if (!https(o.cobranca_url)) return 'preparando';
  return txt(o.vencimento) < hoje ? 'vencida' : 'aberta';
}

/** Junta os dias seguidos com a mesma quantidade de pacientes e a mesma mensalidade. */
function trechosDe(dias: unknown): Trecho[] {
  const lista = (Array.isArray(dias) ? (dias as Linha[]) : [])
    .map((d) => ({ dia: txt(d.dia), pacientes: num(d.pacientes), centavos: num(d.centavos), piloto: d.piloto === true }))
    .sort((a, b) => a.dia.localeCompare(b.dia));
  const saida: Trecho[] = [];
  for (const d of lista) {
    const u = saida[saida.length - 1];
    const seguinte = u ? new Date(Date.parse(`${u.ate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : '';
    if (u && seguinte === d.dia && u.pacientes === d.pacientes && u.centavos === d.centavos && u.piloto === d.piloto) {
      u.ate = d.dia;
      u.dias += 1;
    } else saida.push({ de: d.dia, ate: d.dia, dias: 1, pacientes: d.pacientes, centavos: d.centavos, piloto: d.piloto });
  }
  return saida;
}

export type LinhaDaFaixa = { de: number; ate: number | null; preco: number; pacientes: number; centavos: number };

/**
 * Abre o valor previsto do mês por faixa de preço. A conta é do banco
 * (mensalidade_centavos); aqui ela só é dividida para mostrar na tela.
 * `pacientes` é a média do mês: igual à quantidade do dia quando ela não muda.
 * null = as faixas de hoje não explicam os valores do banco (preço mudou no meio
 * do mês), e então não há um quadro certo para mostrar.
 */
export function previstoPorFaixa(m: MesAtual, faixas: Faixa[]): LinhaDaFaixa[] | null {
  const trechos = [...m.passados, ...m.restantes].filter((t) => !t.piloto);
  if (trechos.length === 0 || faixas.length === 0 || m.diasNoMes <= 0) return null;
  const naFaixa = (pacientes: number, i: number) => Math.max(0, Math.min(pacientes, faixas[i].ate ?? Infinity) - (faixas[i - 1]?.ate ?? 0));
  if (trechos.some((t) => faixas.reduce((s, f, i) => s + naFaixa(t.pacientes, i) * f.centavos, 0) !== t.centavos)) return null;
  // Arredonda o acumulado, para as linhas somarem exatamente o total.
  let acumulado = 0;
  return faixas.map((f, i) => {
    const pacientesDia = trechos.reduce((s, t) => s + naFaixa(t.pacientes, i) * t.dias, 0);
    const antes = Math.round(acumulado / m.diasNoMes);
    acumulado += pacientesDia * f.centavos;
    return { de: (faixas[i - 1]?.ate ?? 0) + 1, ate: f.ate, preco: f.centavos, pacientes: pacientesDia / m.diasNoMes, centavos: Math.round(acumulado / m.diasNoMes) - antes };
  });
}

/** null = o banco ainda não tem a migração do mês atual (a tela só não mostra a previsão). */
export async function mesAtualDaClinica(org: string): Promise<MesAtual | null> {
  let r: Linha;
  try {
    r = (await chamar<Linha | null>('clinica_mes_atual', { p_org: org })) ?? {};
  } catch (e) {
    if (e instanceof Error && /could not find/i.test(e.message)) return null;
    throw e;
  }
  const dias = Array.isArray(r.dias) ? (r.dias as Linha[]) : [];
  return {
    competencia: txt(r.competencia),
    ateOntem: num(r.ate_ontem_centavos),
    previsto: num(r.previsto_centavos),
    diasNoMes: num(r.dias_no_mes),
    passados: trechosDe(dias.filter((d) => d.previsto !== true)),
    restantes: trechosDe(dias.filter((d) => d.previsto === true)),
    soPiloto: dias.length > 0 && dias.every((d) => d.piloto === true),
    pacientes: Array.isArray(r.pacientes)
      ? (r.pacientes as Linha[]).map((p) => ({
          nome: txt(p.nome) || null,
          contratos: (Array.isArray(p.contratos) ? p.contratos : []).map(num).filter((n) => n > 0),
          periodos: (Array.isArray(p.periodos) ? (p.periodos as Linha[]) : []).map((x) => ({ de: txt(x.de), ate: txt(x.ate) })).filter((x) => x.de && x.ate),
        }))
      : null,
  };
}

export async function financeiroDaClinica(org: string): Promise<Financeiro> {
  const r = (await chamar<Linha | null>('clinica_financeiro', { p_org: org })) ?? {};
  const hoje = txt(r.hoje);
  const k = r.condicoes as Linha | null;
  const rj = r.reajuste as Linha | null | undefined;
  const situacao = rj?.situacao;
  return {
    reajuste:
      rj && txt(rj.data) && (situacao === 'previsto' || situacao === 'marcado' || situacao === 'atrasado')
        ? { data: txt(rj.data), situacao }
        : null,
    emailDaCobranca: txt(r.email_da_cobranca) || null,
    condicoes: k
      ? {
          faixas: (Array.isArray(k.faixas) ? (k.faixas as Linha[]) : []).map((f) => ({ ate: f.ate === null || f.ate === undefined ? null : num(f.ate), centavos: num(f.centavos) })),
          multa: num(k.multa_pct),
          mora: num(k.mora_dia_pct),
          diaVencimento: num(k.dia_vencimento),
          aceitaCartao: k.aceita_cartao === true,
          piloto: k.piloto === true,
        }
      : null,
    faturas: (Array.isArray(r.faturas) ? (r.faturas as Linha[]) : []).map((o) => {
      const n = o.nota as Linha | null;
      return {
        id: txt(o.id),
        competencia: txt(o.competencia),
        situacao: situacaoDa(o, hoje),
        vencimento: txt(o.vencimento),
        trechos: trechosDe(o.dias),
        diasNoMes: num(o.dias_no_mes),
        apurado: num(o.apurado_centavos),
        acrescimo: num(o.acrescimo_centavos),
        desconto: num(o.desconto_centavos),
        total: num(o.total_centavos),
        multa: o.multa_pct === null ? null : num(o.multa_pct),
        mora: o.mora_dia_pct === null ? null : num(o.mora_dia_pct),
        link: https(o.cobranca_url),
        cartao: o.cobranca_cartao === true,
        pagoEm: txt(o.pago_em) || null,
        pagoCentavos: o.pago_centavos === null || o.pago_centavos === undefined ? null : num(o.pago_centavos),
        forma: txt(o.pago_forma) || null,
        nota: n
          ? { situacao: n.situacao === 'emitida' || n.situacao === 'cancelando' ? n.situacao : 'preparando', numero: txt(n.numero) || null, data: txt(n.data), pdf: https(n.pdf_url), xml: https(n.xml_url) }
          : null,
      };
    }),
  };
}
