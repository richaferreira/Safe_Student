/**
 * Regras de domínio do Safe Student: permissões, escopo de alunos e sequência de entrada/saída.
 */
function normalizeToken(value) {
  return String(value || '').trim().toUpperCase();
}

function canRegisterAttendance(role) {
  return ['PORTARIA', 'GESTAO'].includes(role);
}

function canManageSchool(role) {
  return ['GESTAO'].includes(role);
}

function canViewAudit(role) {
  return ['GESTAO'].includes(role);
}

function canMessageRole(fromRole, toRole) {
  const rules = {
    RESPONSAVEL: ['GESTAO', 'PORTARIA'],
    PORTARIA: ['RESPONSAVEL', 'GESTAO'],
    GESTAO: ['RESPONSAVEL', 'PORTARIA'],
  };
  return Boolean(rules[fromRole]?.includes(toRole));
}

function allowedStudentIds(user, db) {
  if (!user) return [];
  if (user.role === 'RESPONSAVEL') return (user.studentIds || []).filter(id => db.students.some(s => s.id === id && s.status === 'ATIVO'));
  if (['PORTARIA', 'GESTAO'].includes(user.role)) {
    return db.students.filter((s) => s.status === 'ATIVO').map((s) => s.id);
  }
  return [];
}

function validateAttendanceSequence(records, type) {
  const sorted = [...records].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const last = sorted[sorted.length - 1];
  if (type === 'ENTRADA' && last && last.type === 'ENTRADA') {
    return { ok: false, error: 'Já existe entrada pendente para este aluno hoje.' };
  }
  if (type === 'SAIDA' && (!last || last.type !== 'ENTRADA')) {
    return { ok: false, error: 'Não há entrada válida para registrar saída.' };
  }
  return { ok: true };
}

function attendanceRate(records, schoolDays = 20, dayKey = (value) => String(value || '').slice(0, 10)) {
  const uniqueDays = new Set(
    records
      .filter((r) => r.type === 'ENTRADA')
      .map((r) => dayKey(r.timestamp))
      .filter(Boolean),
  );
  return schoolDays > 0 ? Math.min(100, Math.round((uniqueDays.size / schoolDays) * 100)) : 0;
}

/**
 * Formata uma permanência em minutos para a mensagem exibida à portaria e aos responsáveis.
 * Exemplos: 0 -> "menos de 1 min", 35 -> "35 min", 60 -> "1 h", 205 -> "3 h 25 min".
 */
function formatStayMinutes(minutes) {
  const total = Math.max(0, Math.floor(Number(minutes) || 0));
  if (total < 1) return 'menos de 1 min';
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * Permanência atual do aluno: tempo desde a última ENTRADA do dia, quando ele está dentro da escola.
 * Retorna null se não houver registros ou se o último evento do dia for uma SAÍDA.
 */
function currentStay(todayRecords, reference = new Date()) {
  const ordered = [...(todayRecords || [])].sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
  const last = ordered[ordered.length - 1];
  if (!last || last.type !== 'ENTRADA') return null;
  const minutes = Math.max(0, Math.floor((new Date(reference).getTime() - new Date(last.timestamp).getTime()) / 60000));
  return { since: last.timestamp, minutes, label: formatStayMinutes(minutes) };
}

module.exports = {
  formatStayMinutes,
  currentStay,
  normalizeToken,
  canRegisterAttendance,
  canManageSchool,
  canViewAudit,
  canMessageRole,
  allowedStudentIds,
  validateAttendanceSequence,
  attendanceRate,
};
