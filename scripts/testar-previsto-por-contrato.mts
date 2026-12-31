/**
 * testar-previsto-por-contrato.mts — confere a divisão da previsão do mês por
 * faixa e por contrato (src/servidor/previsto-por-contrato.ts).
 *
 * Como rodar:  npm run test:previsto   (só precisa do node 22.18 ou mais novo)
 */
import assert from 'node:assert/strict';

import { juntarDias, quadroPorContrato, type MesComPacientes, type PacienteDoMes } from '../src/servidor/previsto-por-contrato.ts';

const FAIXAS = [
  { ate: 10, centavos: 50_000 },
  { ate: 20, centavos: 45_000 },
  { ate: 30, centavos: 40_000 },
  { ate: 40, centavos: 35_000 },
  { ate: null, centavos: 30_000 },
];
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const mensalidade = (n: number, faixas = FAIXAS) => {
  let antes = 0;
  let t = 0;
  for (const f of faixas) {
    t += Math.max(0, Math.min(n, f.ate ?? n) - antes) * f.centavos;
    antes = f.ate ?? antes;
  }
  return t;
};
const paciente = (nome: string, numero: number, ...periodos: [number, number][]): PacienteDoMes => ({
  nome,
  contratos: [numero],
  periodos: periodos.map(([de, ate]) => ({ de: dia(de), ate: dia(ate) })),
});

/** Monta o mês como o banco manda: um trecho por dia, contando os pacientes da lista. */
function mes(pacientes: PacienteDoMes[] | null, lista: PacienteDoMes[], opcoes: { piloto?: (d: number) => boolean; faixas?: (d: number) => typeof FAIXAS; hoje?: number } = {}): MesComPacientes {
  const D = 31;
  const trechos = Array.from({ length: D }, (_, i) => {
    const d = dia(i + 1);
    const n = lista.filter((p) => p.periodos.some((x) => x.de <= d && d <= x.ate)).length;
    return { de: d, ate: d, pacientes: n, centavos: mensalidade(n, opcoes.faixas?.(i + 1) ?? FAIXAS), piloto: opcoes.piloto?.(i + 1) ?? false };
  });
  const soma = trechos.filter((t) => !t.piloto).reduce((s, t) => s + t.centavos, 0);
  const hoje = opcoes.hoje ?? 27;
  return { previsto: Math.round(soma / D), diasNoMes: D, passados: trechos.slice(0, hoje - 1), restantes: trechos.slice(hoje - 1), pacientes };
}

let testes = 0;
function teste(nome: string, f: () => void) {
  f();
  testes += 1;
  console.log(`✓ ${nome}`);
}

// 1. O caso da Clínica Teste Origens: 12 o mês todo e 1 até 27/12.
teste('12 pacientes o mês todo e 1 até 27/12', () => {
  const lista = [...Array.from({ length: 12 }, (_, i) => paciente(`Pessoa ${String(i + 1).padStart(2, '0')}`, i + 1, [1, 31])), paciente('Maria Souza', 13, [1, 27])];
  const m = mes(lista, lista);
  assert.equal(m.previsto, 629_194); // R$ 6.291,94, igual ao print
  const q = quadroPorContrato(m, FAIXAS);
  assert.ok(q);
  assert.equal(q.length, 2); // faixas sem ninguém somem
  assert.deepEqual([q[0].de, q[0].ate, q[0].inteiros, q[0].centavosInteiros, q[0].parciais.length], [1, 10, 10, 500_000, 0]);
  assert.deepEqual([q[1].de, q[1].ate, q[1].inteiros, q[1].centavosInteiros], [11, 20, 2, 90_000]);
  assert.deepEqual(q[1].parciais, [{ nome: 'Maria Souza', contratos: [13], dias: 27, periodos: [{ de: dia(1), ate: dia(27) }], centavos: 39_194 }]);
});

// 2. Dois parciais no mesmo mês, um empurrando o outro para a faixa de cima em parte dos dias.
teste('dois parciais: o que contou menos dias fica por último e pode mudar de faixa', () => {
  const faixas = [
    { ate: 2, centavos: 10_000 },
    { ate: null, centavos: 5_000 },
  ];
  const lista = [paciente('Ana', 1, [1, 31]), paciente('Bia', 2, [1, 20]), paciente('Caio', 3, [10, 31])];
  const m = mes(lista, lista, { faixas: () => faixas });
  const q = quadroPorContrato(m, faixas);
  assert.ok(q);
  // Caio (22 dias) conta antes de Bia (20 dias): fica todo na 1ª faixa.
  assert.deepEqual(
    q[0].parciais.map((p) => [p.nome, p.dias]),
    [
      ['Caio', 22],
      ['Bia', 9],
    ]
  );
  assert.deepEqual(q[0].parciais[1].periodos, [{ de: dia(1), ate: dia(9) }]);
  assert.deepEqual(q[1].parciais.map((p) => [p.nome, p.dias, p.periodos]), [['Bia', 11, [{ de: dia(10), ate: dia(20) }]]]);
  assert.equal(q[1].inteiros, 0);
  const total = q.reduce((s, f) => s + f.centavosInteiros + f.parciais.reduce((t, p) => t + p.centavos, 0), 0);
  assert.equal(total, m.previsto);
});

// 3. Começou no meio do mês, saiu e voltou: um contrato, dois períodos.
teste('começa no meio do mês e tem uma pausa', () => {
  const lista = [paciente('Ana', 1, [1, 31]), paciente('Bia', 2, [5, 10], [20, 31])];
  const m = mes(lista, lista);
  const q = quadroPorContrato(m, FAIXAS);
  assert.ok(q);
  assert.deepEqual(q[0].parciais[0].periodos, [
    { de: dia(5), ate: dia(10) },
    { de: dia(20), ate: dia(31) },
  ]);
  assert.equal(q[0].parciais[0].dias, 18);
  assert.equal(q[0].inteiros, 1);
});

// 4. Dias de piloto não entram: ninguém conta o mês todo.
teste('piloto até o dia 10: todos parciais, só com os dias cobrados', () => {
  const lista = [paciente('Ana', 1, [1, 31]), paciente('Bia', 2, [1, 31])];
  const m = mes(lista, lista, { piloto: (d) => d <= 10 });
  const q = quadroPorContrato(m, FAIXAS);
  assert.ok(q);
  assert.equal(q[0].inteiros, 0);
  assert.deepEqual(
    q[0].parciais.map((p) => [p.nome, p.dias, p.periodos[0].de]),
    [
      ['Ana', 21, dia(11)],
      ['Bia', 21, dia(11)],
    ]
  );
  assert.equal(q[0].parciais.reduce((s, p) => s + p.centavos, 0), m.previsto);
});

// 5. Sem como explicar: volta para o quadro antigo.
teste('sem lista, lista que não bate ou preço que mudou: null', () => {
  const lista = [paciente('Ana', 1, [1, 31]), paciente('Bia', 2, [1, 15])];
  assert.equal(quadroPorContrato(mes(null, lista), FAIXAS), null);
  assert.equal(quadroPorContrato(mes([lista[0]], lista), FAIXAS), null);
  const caro = FAIXAS.map((f) => ({ ...f, centavos: f.centavos + 1_000 }));
  assert.equal(quadroPorContrato(mes(lista, lista, { faixas: (d) => (d < 15 ? FAIXAS : caro) }), FAIXAS), null);
});

// 6. Quase 50 pacientes, entrando e saindo: as linhas somam sempre o total do banco.
teste('muitos pacientes entrando e saindo: soma exata', () => {
  for (let semente = 1; semente <= 200; semente++) {
    let x = semente;
    const aleatorio = (n: number) => {
      x = (x * 1_103_515_245 + 12_345) % 2_147_483_648;
      return x % n;
    };
    const lista = Array.from({ length: 1 + aleatorio(50) }, (_, i) => {
      const de = aleatorio(3) === 0 ? 1 + aleatorio(31) : 1;
      const ate = aleatorio(3) === 0 ? de + aleatorio(32 - de) : 31;
      return paciente(`P${i}`, i + 1, [de, ate]);
    });
    const m = mes(lista, lista, { hoje: 1 + aleatorio(31) });
    const q = quadroPorContrato(m, FAIXAS);
    assert.ok(q, `semente ${semente}`);
    const total = q.reduce((s, f) => s + f.centavosInteiros + f.parciais.reduce((t, p) => t + p.centavos, 0), 0);
    assert.equal(total, m.previsto, `semente ${semente}`);
    assert.equal(
      q.reduce((s, f) => s + f.inteiros, 0),
      lista.filter((p) => p.periodos[0].de === dia(1) && p.periodos[0].ate === dia(31)).length
    );
  }
});

teste('juntarDias', () => {
  assert.deepEqual(juntarDias([dia(1), dia(2), dia(4)]), [
    { de: dia(1), ate: dia(2) },
    { de: dia(4), ate: dia(4) },
  ]);
  assert.deepEqual(juntarDias(['2026-11-30', '2026-12-01']), [{ de: '2026-11-30', ate: '2026-12-01' }]);
});

console.log(`TODOS OS ${testes} TESTES DA PREVISÃO POR CONTRATO PASSARAM`);
