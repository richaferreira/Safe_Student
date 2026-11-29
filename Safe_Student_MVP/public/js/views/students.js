/**
 * Lista de alunos e matrícula integrada com responsáveis.
 *
 * Arquivo organizado para facilitar leitura, manutenção e apresentação acadêmica.
 */
// Carrega alunos e, para a Gestão, também turmas e responsáveis ativos.
async function loadStudents(){
  const requests=[api('/api/students')];
  if(isManager())requests.push(api('/api/classes'),api('/api/guardians'));
  const result=await Promise.all(requests);
  students=result[0].students||[];
  if(isManager()){
    classCatalog=result[1].classes||[];
    guardianData=result[2];
    guardianCatalog=guardianData.guardians.filter(g=>g.status==='ATIVO')
  }
  renderStudents();
  populateStudentSelectors();
}
function stateBadge(student){
  const state=student.operational?.state||'SEM_REGISTRO';
  const label=state==='DENTRO'?'DENTRO*':state==='FORA'?'FORA*':'SEM REGISTRO';
  const cls=state==='DENTRO'?'inside':state==='FORA'?'outside':'neutral';
  return `<span class="status-badge ${cls}" title="Estado derivado do último evento de portaria de hoje">${label}</span>`
}
function renderStudents(){
  const term=($('studentSearch')?.value||'').trim().toLocaleLowerCase('pt-BR');
  const status=$('studentStatusFilter')?.value||'';
  const list=students.filter(s=>(!status||s.status===status)&&(!term||[s.name,s.enrollment,s.className].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(term))));
  $('studentsTable').innerHTML=`<table><thead><tr><th>Aluno</th><th>Turma</th><th>Situação operacional</th><th>Responsáveis</th><th>Status</th><th>Ações</th></tr></thead><tbody>${list.map(s=>`<tr><td><div class="person-cell"><span class="student-avatar sm">${
    initials(s.name)
  }
  </span><span><button type="button" class="student-name-link" data-student-profile="${s.id}">${escapeHtml(s.name)}</button><small>${
    escapeHtml(s.enrollment)
  }
  </small></span></div></td><td>${
    escapeHtml(s.className)
  }
  </td><td>${stateBadge(s)}<small class="table-sub">${s.operational?.lastTimestamp?fmt(s.operational.lastTimestamp):'Hoje sem evento'}</small></td><td>${(s.guardians||[]).length?(s.guardians||[]).map(g=>`<span class="guardian-chip">${escapeHtml(g.name)} · ${g.status==='CONVITE_PENDENTE'?'convite':'ativo'}</span>`).join(' '):'<span class="muted">Sem vínculo</span>'}</td><td><span class="status-badge ${s.status==='ATIVO'?'inside':'neutral'}">${s.status}</span></td><td class="actions">${isOperator()&&s.status==='ATIVO'&&s.token?`<button class="text-btn" data-use-token="${escapeHtml(s.token)}">Portaria</button>`:''}${isManager()?`<button class="text-btn" data-edit-student="${s.id}">Editar</button><button class="text-btn" data-link-student="${s.id}">+ Responsável</button>`:''}</td></tr>`).join('')}</tbody></table>${!list.length?'<p class="empty">Nenhum aluno encontrado.</p>':''}`;
}
function populateStudentSelectors(){
  if(isManager()){
    const activeClasses = classCatalog.filter(c => (c.status || 'ATIVO') === 'ATIVO');
    const opts = (activeClasses.length ? activeClasses : classCatalog)
      .map(c => `<option value="${c.id}">${escapeHtml(c.name)} · ${escapeHtml(c.shift)}</option>`).join('');
    if ($('newStudentClass')) $('newStudentClass').innerHTML = opts;
    const allOpts = classCatalog
      .map(c => `<option value="${c.id}">${escapeHtml(c.name)} · ${escapeHtml(c.shift)}${(c.status || 'ATIVO') === 'INATIVO' ? ' (Inativa)' : ''}</option>`).join('');
    if ($('editStudentClass')) $('editStudentClass').innerHTML = allOpts;
    if ($('linkStudent')) $('linkStudent').innerHTML=students.filter(s=>s.status==='ATIVO').map(s=>`<option value="${s.id}">${escapeHtml(s.name)} · ${escapeHtml(s.className)}</option>`).join('');
    if ($('linkGuardian')) $('linkGuardian').innerHTML=guardianCatalog.map(g=>`<option value="${g.id}">${escapeHtml(g.name)} · ${escapeHtml(g.email)}</option>`).join('');
  }
  if ($('studentTokenOptions')) $('studentTokenOptions').innerHTML=students.filter(s=>s.token&&s.status==='ATIVO').map(s=>`<option value="${escapeHtml(s.token)}">${escapeHtml(s.name)} · ${escapeHtml(s.className)}</option>`).join('');
}
function defaultGuardian(){return {mode:'new',guardianId:'',name:'',email:'',phone:'',relationship:'Mãe',cpf:''}}
let wizardStep=1;
const GUARDIAN_LIMIT=4;
function renderGuardianRows(){
  $('guardianRows').innerHTML=guardianDrafts.map((g,i)=>`<article class="guardian-builder-row" data-guardian-index="${i}"><div class="guardian-builder-head"><strong>Responsável ${i+1}</strong>${guardianDrafts.length>1?`<button type="button" class="text-btn danger" data-remove-guardian="${i}">Remover</button>`:''}</div><div class="guardian-kind" role="radiogroup" aria-label="Tipo de responsável ${i+1}"><label><input type="radio" name="gkind${i}" data-g-field="mode" value="new" ${g.mode==='new'?'checked':''}/> Novo responsável (recebe convite)</label><label><input type="radio" name="gkind${i}" data-g-field="mode" value="existing" ${g.mode==='existing'?'checked':''}/> Conta já ativa</label></div>${g.mode==='existing'?(guardianCatalog.length?`<label>Responsável ativo<select data-g-field="guardianId">${guardianCatalog.map(x=>`<option value="${x.id}" ${g.guardianId===x.id?'selected':''}>${escapeHtml(x.name)} · ${escapeHtml(x.email)}</option>`).join('')}</select></label>`:'<p class="hint">Nenhuma conta de responsável ativa. Escolha “Novo responsável”.</p>'):`<div class="form-grid"><label>Nome<input data-g-field="name" value="${escapeHtml(g.name)}" autocomplete="off" /></label><label>E-mail<input data-g-field="email" type="email" value="${escapeHtml(g.email)}" autocomplete="off" /></label><label>Telefone (com DDD)<input data-g-field="phone" type="tel" inputmode="tel" value="${escapeHtml(g.phone)}" placeholder="(22) 99999-9999" /></label><label>Vínculo<select data-g-field="relationship">${['Mãe','Pai','Responsável legal','Outro'].map(r=>`<option ${g.relationship===r?'selected':''}>${r}</option>`).join('')}</select></label><label>CPF (opcional)<input data-g-field="cpf" value="${escapeHtml(g.cpf)}" placeholder="000.000.000-00" /></label></div>`}</article>`).join('');
  const add=$('addGuardianBtn'); if(add){add.disabled=guardianDrafts.length>=GUARDIAN_LIMIT;add.title=add.disabled?'Limite de quatro responsáveis por matrícula.':''}
  updateStudentReview();
}
function guardianLabel(g){return g.mode==='existing'?(guardianCatalog.find(x=>x.id===g.guardianId)?.name||'Conta existente'):(g.name||'Novo responsável')}
function updateStudentReview(){
  if(!$('studentReview'))return;
  const student=$('newStudentName').value.trim()||'—';
  const enrollment=$('newStudentEnrollment').value.trim()||'—';
  const className=$('newStudentClass').selectedOptions[0]?.textContent||'—';
  $('studentReview').innerHTML=`<dl class="review-list"><div><dt>Aluno</dt><dd>${escapeHtml(student)}</dd></div><div><dt>Matrícula</dt><dd>${escapeHtml(enrollment)}</dd></div><div><dt>Turma</dt><dd>${escapeHtml(className)}</dd></div></dl><h4>Responsáveis (${guardianDrafts.length})</h4><ul class="review-guardians">${guardianDrafts.map(g=>`<li><strong>${escapeHtml(guardianLabel(g))}</strong><span>${g.mode==='existing'?'Conta já ativa, será vinculada':`${escapeHtml(g.relationship)} · ${escapeHtml(g.email||'sem e-mail')} · recebe convite`}</span></li>`).join('')}</ul><p class="hint">Responsáveis novos recebem um código de ativação ao salvar. Ele é mostrado uma única vez.</p>`;
}
function syncGuardianDraftFromEvent(target){const row=target.closest('[data-guardian-index]');if(!row)return;const index=Number(row.dataset.guardianIndex);const field=target.dataset.gField;if(!field)return;guardianDrafts[index][field]=target.value;if(field==='mode'){if(target.value==='existing'&&!guardianDrafts[index].guardianId)guardianDrafts[index].guardianId=guardianCatalog[0]?.id||'';renderGuardianRows()}else updateStudentReview()}
function validateWizardStep(step){
  if(step===1){
    if($('newStudentName').value.trim().length<2)return 'Informe o nome completo do aluno.';
    if($('newStudentEnrollment').value.trim().length<3)return 'Informe a matrícula (mínimo de 3 caracteres).';
    if(!$('newStudentClass').value)return 'Escolha uma turma ativa. Se ainda não existe, use “+ Nova turma”.';
  }
  if(step===2){
    if(!guardianDrafts.length)return 'Adicione pelo menos um responsável.';
    for(let i=0;i<guardianDrafts.length;i++){const g=guardianDrafts[i];
      if(g.mode==='existing'){if(!g.guardianId)return `Responsável ${i+1}: selecione uma conta ativa.`}
      else{
        if(g.name.trim().length<2)return `Responsável ${i+1}: informe o nome.`;
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email.trim()))return `Responsável ${i+1}: informe um e-mail válido.`;
        const ph=g.phone.replace(/\D/g,'');if(ph.length<10||ph.length>13)return `Responsável ${i+1}: informe o telefone com DDD (10 a 13 dígitos).`;
        const cp=g.cpf.replace(/\D/g,'');if(cp&&cp.length!==11)return `Responsável ${i+1}: o CPF precisa ter 11 dígitos ou ficar em branco.`;
      }
    }
  }
  return '';
}
function setWizardStep(step){
  wizardStep=step;
  document.querySelectorAll('#studentFormPanel [data-step]').forEach(el=>el.classList.toggle('hidden',Number(el.dataset.step)!==step));
  document.querySelectorAll('#wizardSteps [data-step-indicator]').forEach(li=>{const n=Number(li.dataset.stepIndicator);li.classList.toggle('active',n===step);li.classList.toggle('done',n<step)});
  $('wizardBackBtn').classList.toggle('hidden',step===1);
  $('wizardNextBtn').classList.toggle('hidden',step===3);
  $('saveStudentBtn').classList.toggle('hidden',step!==3);
  $('wizardError').classList.add('hidden');
  if(step===3)updateStudentReview();
}
function wizardNext(){
  const msg=validateWizardStep(wizardStep);
  if(msg){$('wizardError').textContent=msg;$('wizardError').classList.remove('hidden');return}
  setWizardStep(Math.min(3,wizardStep+1));
}
function wizardBack(){setWizardStep(Math.max(1,wizardStep-1))}
function showWizardError(message){
  const text=String(message||'Não foi possível salvar.');
  const step=/respons|telefone|e-mail|cpf|convite/i.test(text)?2:(/matr[ií]cula|turma|nome/i.test(text)?1:wizardStep);
  setWizardStep(step);$('wizardError').textContent=text;$('wizardError').classList.remove('hidden');
}
function closeStudentForm(){$('studentFormPanel').classList.add('hidden')}
function openStudentForm(){guardianDrafts=[defaultGuardian()];$('newStudentName').value='';$('newStudentEnrollment').value='';$('invitationResult').classList.add('hidden');['editStudentPanel','linkPanel'].forEach(id=>$(id)&&$(id).classList.add('hidden'));renderGuardianRows();setWizardStep(1);$('studentFormPanel').classList.remove('hidden');$('newStudentName').focus()}
// Envia aluno e responsáveis em uma única operação para evitar matrícula sem vínculo familiar.
async function saveStudent(){
  const guardians=guardianDrafts.map(g=>g.mode==='existing'?{guardianId:g.guardianId}:{guardian:{name:g.name,email:g.email,phone:g.phone,relationship:g.relationship,cpf:g.cpf}});
  const result=await api('/api/students',{method:'POST',body:JSON.stringify({name:$('newStudentName').value,enrollment:$('newStudentEnrollment').value,classId:$('newStudentClass').value,guardians})});
  closeStudentForm();
  const invitationResults=result.invitations||[];$('invitationResult').classList.toggle('hidden',!invitationResults.length);
  $('invitationList').innerHTML=invitationResults.map(({invitation,activationCode})=>`<article class="invite-result"><div><strong>${escapeHtml(invitation.name)}</strong><span>${escapeHtml(invitation.email)}</span></div><code>${escapeHtml(activationCode)}</code><button class="btn secondary" data-copy-invite="${escapeHtml(invitation.email)}|${escapeHtml(activationCode)}">Copiar convite</button></article>`).join('');
  toast(`Matrícula criada com ${result.student.guardians?.length||guardians.length} responsável(is).`);await loadStudents();await loadDashboard();await goView('students');
}
