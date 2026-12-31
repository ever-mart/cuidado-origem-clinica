/**
 * previsto-por-contrato.ts — abre o valor previsto do mês por faixa de preço,
 * sem fração de paciente (pedido do Everson, 28/12/2026).
 *
 * Quem contou o mês todo aparece em número inteiro na faixa dele. Cada contrato
 * que não cobre o mês todo vira uma linha própria, com os dias em que contou.
 * A conta é do banco (clinica_mes_atual, migração 20270320120000 do Cuidado em
 * Dia); aqui ela só é dividida para mostrar na tela, e as linhas somam
 * exatamente o previsto do banco.
 *
 * Quem fica em qual faixa: primeiro quem contou o mês todo, depois os parciais,
 * do que contou mais dias para o que contou menos. Assim o parcial é sempre o
 * último a contar e cai na faixa mais alta daquele dia.
 *
 * Sem imports de propósito: dá para testar com o node direto.
 */

export type Periodo = { de: string; ate: string };
/** Um paciente contado no mês: nome, números dos contratos e dias seguidos em que contou. */
export type PacienteDoMes = { nome: string | null; contratos: number[]; periodos: Periodo[] };
type FaixaDePreco = { ate: number | null; centavos: number };
type TrechoDoMes = { de: string; ate: string; pacientes: number; centavos: number; piloto: boolean };
export type MesComPacientes = { previsto: number; diasNoMes: number; passados: TrechoDoMes[]; restantes: TrechoDoMes[]; pacientes: PacienteDoMes[] | null };

/** Um contrato que não contou o mês todo, numa faixa. */
export type ParcialDoQuadro = { nome: string | null; contratos: number[]; dias: number; periodos: Periodo[]; centavos: number };
/** Uma faixa com gente: quantos contaram o mês todo nela e os parciais. */
export type FaixaDoQuadro = { de: number; ate: number | null; preco: number; inteiros: number; centavosInteiros: number; parciais: ParcialDoQuadro[] };

const UM_DIA = 86_400_000;
const somarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * UM_DIA).toISOString().slice(0, 10);

function diasEntre(de: string, ate: string): string[] {
  const saida: string[] = [];
  for (let d = de; d <= ate && saida.length < 400; d = somarDias(d, 1)) saida.push(d);
  return saida;
}

/** Dias (já em ordem) → períodos de dias seguidos. */
export function juntarDias(dias: string[]): Periodo[] {
  const saida: Periodo[] = [];
  for (const d of dias) {
    const u = saida[saida.length - 1];
    if (u && somarDias(u.ate, 1) === d) u.ate = d;
    else saida.push({ de: d, ate: d });
  }
  return saida;
}

/** Mensalidade de uma quantidade de pacientes, com cada faixa valendo só para os pacientes dentro dela. */
function mensalidade(pacientes: number, faixas: FaixaDePreco[]): number {
  let antes = 0;
  let total = 0;
  for (const f of faixas) {
    total += Math.max(0, Math.min(pacientes, f.ate ?? pacientes) - antes) * f.centavos;
    antes = f.ate ?? antes;
  }
  return total;
}

/**
 * null = não dá para montar este quadro (banco sem a lista de pacientes, preço
 * mudou no meio do mês, ou a lista não bate com a contagem de algum dia). A
 * tela então mostra o quadro antigo, com a média.
 */
export function quadroPorContrato(m: MesComPacientes, faixas: FaixaDePreco[]): FaixaDoQuadro[] | null {
  if (!m.pacientes || faixas.length === 0 || m.diasNoMes <= 0) return null;
  const D = m.diasNoMes;

  // Dias com cobrança, com a quantidade e a mensalidade do banco.
  const contagem = new Map<string, number>();
  for (const t of [...m.passados, ...m.restantes]) {
    if (t.piloto) continue;
    if (mensalidade(t.pacientes, faixas) !== t.centavos) return null; // preço mudou no meio do mês
    for (const d of diasEntre(t.de, t.ate)) contagem.set(d, t.pacientes);
  }
  if (contagem.size === 0) return null;

  // Os dias com cobrança de cada paciente.
  const pessoas = m.pacientes
    .map((p) => ({ p, dias: p.periodos.flatMap((x) => diasEntre(x.de, x.ate)).filter((d) => contagem.has(d)) }))
    .filter((x) => x.dias.length > 0);
  for (const [dia, n] of contagem) {
    if (pessoas.filter((x) => x.dias.includes(dia)).length !== n) return null; // lista não bate com a contagem
  }

  const porNome = (a: PacienteDoMes, b: PacienteDoMes) => (a.nome ?? '\uffff').localeCompare(b.nome ?? '\uffff', 'pt-BR');
  const inteiros = pessoas.filter((x) => x.dias.length === D);
  const parciais = pessoas
    .filter((x) => x.dias.length < D)
    .sort((a, b) => b.dias.length - a.dias.length || (a.p.contratos[0] ?? Infinity) - (b.p.contratos[0] ?? Infinity) || porNome(a.p, b.p));

  // Faixa de quem é o n-ésimo a contar.
  const faixaDo = (n: number) => {
    const i = faixas.findIndex((f) => f.ate === null || n <= f.ate);
    return i < 0 ? faixas.length - 1 : i;
  };

  // Quantos do mês todo em cada faixa (eles contam primeiro, todo dia na mesma posição).
  const qtInteiros = faixas.map(() => 0);
  for (let n = 1; n <= inteiros.length; n++) qtInteiros[faixaDo(n)] += 1;

  // Cada parcial, dia a dia: a posição dele é depois dos inteiros e dos parciais à frente que contaram naquele dia.
  const diasDoParcial = parciais.map(() => faixas.map(() => [] as string[]));
  const conjuntos = parciais.map((x) => new Set(x.dias));
  for (const dia of [...contagem.keys()].sort()) {
    let n = inteiros.length;
    parciais.forEach((_, j) => {
      if (!conjuntos[j].has(dia)) return;
      n += 1;
      diasDoParcial[j][faixaDo(n)].push(dia);
    });
  }

  // Valores: soma tudo antes e arredonda o acumulado, como o banco (que arredonda só no total).
  let acumulado = 0;
  const parte = (numerador: number) => {
    const antes = Math.round(acumulado / D);
    acumulado += numerador;
    return Math.round(acumulado / D) - antes;
  };
  const quadro: FaixaDoQuadro[] = [];
  faixas.forEach((f, i) => {
    const centavosInteiros = parte(qtInteiros[i] * f.centavos * D);
    const linhas: ParcialDoQuadro[] = [];
    parciais.forEach((x, j) => {
      const dias = diasDoParcial[j][i];
      if (dias.length === 0) return;
      linhas.push({ nome: x.p.nome, contratos: x.p.contratos, dias: dias.length, periodos: juntarDias(dias), centavos: parte(f.centavos * dias.length) });
    });
    if (qtInteiros[i] === 0 && linhas.length === 0) return;
    quadro.push({ de: (faixas[i - 1]?.ate ?? 0) + 1, ate: f.ate, preco: f.centavos, inteiros: qtInteiros[i], centavosInteiros, parciais: linhas });
  });
  if (Math.round(acumulado / D) !== m.previsto) return null; // não deveria acontecer: a conta é a mesma do banco
  return quadro;
}
