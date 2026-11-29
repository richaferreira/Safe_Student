/**
 * Permanência do aluno na escola: formatação e cálculo a partir dos registros do dia.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { formatStayMinutes, currentStay } = require('../../src/services/domain');

test('formatStayMinutes escreve a permanência em português', () => {
  assert.equal(formatStayMinutes(0), 'menos de 1 min');
  assert.equal(formatStayMinutes(1), '1 min');
  assert.equal(formatStayMinutes(35), '35 min');
  assert.equal(formatStayMinutes(60), '1 h');
  assert.equal(formatStayMinutes(205), '3 h 25 min');
  assert.equal(formatStayMinutes(-5), 'menos de 1 min');
});

test('currentStay mede o tempo desde a última entrada quando o aluno está dentro', () => {
  const now = new Date('2026-11-23T15:00:00.000Z');
  const records = [{ type: 'ENTRADA', timestamp: '2026-11-23T11:35:00.000Z' }];
  const stay = currentStay(records, now);
  assert.equal(stay.minutes, 205);
  assert.equal(stay.label, '3 h 25 min');
  assert.equal(stay.since, '2026-11-23T11:35:00.000Z');
});

test('currentStay usa a última entrada quando o aluno entrou mais de uma vez no dia', () => {
  const now = new Date('2026-11-23T15:00:00.000Z');
  const records = [
    { type: 'ENTRADA', timestamp: '2026-11-23T11:00:00.000Z' },
    { type: 'SAIDA', timestamp: '2026-11-23T12:00:00.000Z' },
    { type: 'ENTRADA', timestamp: '2026-11-23T14:30:00.000Z' },
  ];
  assert.equal(currentStay(records, now).minutes, 30);
});

test('currentStay retorna null sem registros ou depois de uma saída', () => {
  assert.equal(currentStay([], new Date()), null);
  assert.equal(currentStay(undefined, new Date()), null);
  assert.equal(currentStay([{ type: 'ENTRADA', timestamp: '2026-11-23T11:00:00.000Z' }, { type: 'SAIDA', timestamp: '2026-11-23T12:00:00.000Z' }], new Date()), null);
});
