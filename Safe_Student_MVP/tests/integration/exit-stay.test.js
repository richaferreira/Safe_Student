/**
 * Saída do aluno: a consulta informa há quanto tempo ele está na escola, o registro de saída
 * devolve a permanência e a notificação do responsável também traz esse tempo.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { hashPassword } = require('../../src/services/security');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-student-stay-test-'));
process.env.SS_DB_PATH = path.join(tempDir, 'safe_student_stay_test.db');
process.env.SS_TIME_ZONE = 'America/Sao_Paulo';
process.env.NODE_ENV = 'test';

const { initializeDatabaseFromObject, readDatabase } = require('../../src/database/repository');
const { dateKey } = require('../../src/utils/dateTime');

// A entrada do aluno s1 foi há alguns minutos, sempre no mesmo dia da escola.
let minutesAgo = 12;
while (minutesAgo > 1 && dateKey(new Date(Date.now() - minutesAgo * 60000).toISOString()) !== dateKey()) minutesAgo -= 1;

function testSeed() {
  const pw = hashPassword('demo123');
  return {
    school: { id: 'school_demo', name: 'Escola Teste', city: 'Saquarema - RJ', mode: 'TEST' },
    users: [
      { id: 'port1', name: 'Porteiro Teste', email: 'portaria@demo.com', passwordHash: pw, role: 'PORTARIA', studentIds: [], status: 'ATIVO' },
      { id: 'resp1', name: 'Responsável Teste', email: 'resp@demo.com', passwordHash: pw, role: 'RESPONSAVEL', studentIds: ['s1', 's2'], status: 'ATIVO' },
    ],
    classes: [{ id: 'c1', name: '6º Ano A', shift: 'Manhã', status: 'ATIVO' }],
    students: [
      { id: 's1', name: 'Estudante 1', enrollment: '2026-001', classId: 'c1', token: 'SS-ALU001', status: 'ATIVO' },
      { id: 's2', name: 'Estudante 2', enrollment: '2026-002', classId: 'c1', token: 'SS-ALU002', status: 'ATIVO' },
    ],
    attendance: [
      { id: 'a1', studentId: 's1', type: 'ENTRADA', method: 'TOKEN_MANUAL', timestamp: new Date(Date.now() - minutesAgo * 60000).toISOString(), registeredBy: 'port1', origin: 'PORTARIA_DEMO' },
    ],
    notifications: [], messages: [], audit: [], feedback: [], guardianInvitations: [],
  };
}

const { server } = require('../../server');
let base;

test.before(async () => {
  initializeDatabaseFromObject(testSeed());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function loginAs(email) {
  const res = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'demo123' }) });
  return (await res.json()).token;
}
async function call(method, url, token, body) {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

test('a consulta de um aluno que está dentro informa o tempo de permanência', async () => {
  const token = await loginAs('portaria@demo.com');
  const res = await call('GET', '/api/attendance/lookup?token=SS-ALU001', token);
  assert.equal(res.status, 200);
  assert.equal(res.data.nextAction, 'SAIDA');
  assert.ok(res.data.stay, 'deveria informar a permanência');
  assert.ok(res.data.stay.minutes >= minutesAgo - 1 && res.data.stay.minutes <= minutesAgo + 1, `minutos: ${res.data.stay.minutes}`);
  assert.match(res.data.stay.label, /min|h/);
  assert.ok(res.data.stay.since);
});

test('a consulta de um aluno que ainda não entrou não traz permanência', async () => {
  const token = await loginAs('portaria@demo.com');
  const res = await call('GET', '/api/attendance/lookup?token=SS-ALU002', token);
  assert.equal(res.data.nextAction, 'ENTRADA');
  assert.equal(res.data.stay, null);
});

test('registrar a entrada não devolve permanência nem fala em permanência na notificação', async () => {
  const token = await loginAs('portaria@demo.com');
  const res = await call('POST', '/api/attendance', token, { token: 'SS-ALU002', type: 'ENTRADA', method: 'TOKEN_MANUAL' });
  assert.equal(res.status, 201);
  assert.equal(res.data.stay, null);
  const msg = readDatabase().notifications.find((n) => /Estudante 2: entrada registrada/.test(n.message));
  assert.ok(msg, 'deveria existir a notificação de entrada');
  assert.doesNotMatch(msg.message, /Permaneceu/);
});

test('registrar a saída devolve a permanência e avisa o responsável com o mesmo tempo', async () => {
  const token = await loginAs('portaria@demo.com');
  const res = await call('POST', '/api/attendance', token, { token: 'SS-ALU001', type: 'SAIDA', method: 'QR_CAMERA' });
  assert.equal(res.status, 201);
  assert.equal(res.data.record.type, 'SAIDA');
  assert.ok(res.data.stay.minutes >= minutesAgo - 1 && res.data.stay.minutes <= minutesAgo + 2);
  const msg = readDatabase().notifications.find((n) => /Estudante 1: saída registrada/.test(n.message));
  assert.ok(msg, 'deveria existir a notificação de saída');
  assert.ok(msg.message.includes(`Permaneceu na escola por ${res.data.stay.label}.`), msg.message);
});

test('depois da saída o aluno deixa de ter permanência em andamento', async () => {
  const token = await loginAs('portaria@demo.com');
  const res = await call('GET', '/api/attendance/lookup?token=SS-ALU001', token);
  assert.equal(res.data.nextAction, 'ENTRADA');
  assert.equal(res.data.stay, null);
});
