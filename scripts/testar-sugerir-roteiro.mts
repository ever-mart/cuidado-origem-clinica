/**
 * testar-sugerir-roteiro.mts — confere o "Sugerir roteiro" do plano de cuidados
 * (src/servidor/sugerir-roteiro.ts).
 *
 * Como rodar:  npm run test:sugerir   (só precisa do node 22.18 ou mais novo)
 */
import assert from 'node:assert/strict';

import { idDaSugestao, sugerirRoteiro, type CuidadoParaSugerir } from '../src/servidor/sugerir-roteiro.ts';

const c = (categoria: string, titulo: string, dados: Record<string, unknown> = {}, ativo = true): CuidadoParaSugerir => ({ categoria, titulo, dados, ativo });

// 1. Curativo vira item de status e foto obrigatória; dor vira número de 0 a 10.
let s = sugerirRoteiro([c('procedimento', 'Curativo da lesão sacral'), c('medicao', 'Escala de dor', { tipo: 'dor' })], []);
assert.deepEqual(
  s.map((x) => [x.secao, x.texto, x.tipo, x.obrigatorio, x.familia]),
  [
    [0, 'Curativo da lesão sacral', 'status', false, true],
    [0, 'Foto: Curativo da lesão sacral', 'foto', true, false],
    [0, 'Dor relatada pelo paciente', 'numero', false, true],
  ]
);
assert.equal(s[2].unidade, 'de 0 a 10');
assert.ok(s.every((x) => x.motivo.startsWith('Plano:')));

// 2. Cuidados desativados não entram; o que o roteiro já tem (mesmo texto, sem acento) também não.
s = sugerirRoteiro([c('procedimento', 'Aspiração', {}, false), c('procedimento', 'Curativo da lesao sacral')], ['Curativo da Lesão Sacral']);
assert.deepEqual(s.map((x) => x.texto), ['Foto: Curativo da lesao sacral']);

// 3. Controle diário, atividade e medição comum vão para "Registros do cuidador".
s = sugerirRoteiro([c('controle_diario', 'Hidratação'), c('atividade', 'Mudança de posição'), c('medicao', 'Pressão arterial', { tipo: 'pressao' })], []);
assert.deepEqual(s.map((x) => [x.secao, x.texto]), [
  [2, 'Hidratação: anotado pelo cuidador'],
  [2, 'Mudança de posição: anotada nos horários'],
  [2, 'Pressão arterial: medida nos horários do plano'],
]);

// 4. Medicamentos com estoque: um item só.
s = sugerirRoteiro([c('medicamento', 'Losartana', { controlarEstoque: true }), c('medicamento', 'Insulina', { controlarEstoque: true }), c('medicamento', 'Dipirona')], []);
assert.equal(s.length, 1);
assert.equal(s[0].motivo, 'Plano: 2 medicamentos com controle de estoque');

// 5. Ids estáveis, curtos e no formato que o banco aceita.
const id = idDaSugestao('Curativo da lesão sacral com um texto bem comprido para cortar');
assert.equal(id, idDaSugestao('Curativo da lesão sacral com um texto bem comprido para cortar'));
assert.ok(/^[A-Za-z0-9_-]{1,40}$/.test(id), id);

console.log('✓ sugerir roteiro: 5 testes passaram');
