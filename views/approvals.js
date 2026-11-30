export function approvalsView(){return `<div class="workspace-head"><div><h1>Approvals</h1><p>Review proposed remediation actions and closure requests.</p></div><div class="workspace-actions"><button class="request" data-action="refresh">Refresh queue</button><button class="request" data-action="reviewer">Switch to Daniel Kim - reviewer</button></div></div><section class="panel page-panel"><div class="approval-summary"><span class="status-dot"></span><b id="approvalCount" aria-live="polite">Loading approval queue</b><span class="muted">Independent review keeps closure decisions trustworthy.</span></div><div class="approval-list" id="approvalList" aria-live="polite"><div class="empty">Loading approval requests</div></div></section>`}

const escapeHtml=(value)=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));

export async function bindApprovals(root,{notify,api}){
  const list=root.querySelector('#approvalList');
  const me=await api('/api/v1/me').catch(()=>({user:{},permissions:[]}));
  const canApprove=(me.permissions||[]).includes('actions:approve');
  const switchButton=root.querySelector('[data-action="reviewer"]');
  const refreshButton=root.querySelector('[data-action="refresh"]');
  if(switchButton&&me.user?.role==='compliance_reviewer') switchButton.classList.add('hidden');
  const load=async()=>{
    if(refreshButton)refreshButton.disabled=true;
    try{
      const result=await api('/api/v1/approvals');
      const count=result.items?.length||0;
      root.querySelector('#approvalCount').textContent=`${count} request${count===1?'':'s'} waiting`;
      const navBadge=document.querySelector('.nav-item[data-view="approvals"] em');
      if(navBadge)navBadge.textContent=count;
      list.innerHTML=(result.items||[]).map(item=>{
        const issueKey=escapeHtml(item.issueKey);
        const action=escapeHtml(item.action||'Review remediation');
        const requester=escapeHtml(item.requester||'Issue owner');
        const issue=escapeHtml(item.issue||'Compliance remediation');
        const reviewerControls=canApprove
          ? `<div class="review-controls"><div class="review-checks"><label><input type="checkbox" data-check="evidenceReviewed" /> Evidence reviewed</label><label><input type="checkbox" data-check="acceptanceCriteriaMet" /> Acceptance criteria met</label><label><input type="checkbox" data-check="independentReviewerConfirmed" /> Independent reviewer confirmed</label><small class="muted">Complete all checks to enable approval.</small></div><div class="approval-actions"><button class="approve" data-action="approve" disabled title="Complete the review checklist first">Approve and close</button><button class="request" data-action="reject">Request changes</button></div></div>`
          : `<div class="review-controls review-waiting"><span class="muted">Waiting for an independent reviewer to verify this request.</span></div>`;
        return `<article class="approval-row" data-approval-id="${escapeHtml(item.id)}"><div><span class="badge approval">Human approval required</span><h2>${issueKey} - ${action}</h2><p>Requested by ${requester} - Issue version ${escapeHtml(item.issueVersion)} - Expires ${new Date(item.expiresAt).toLocaleDateString()}</p><div class="proposal-line"><b>Issue:</b> ${issue} <span class="muted"> - Pending independent review</span></div><div class="approval-evidence"><b>Evidence:</b> ${item.evidenceState?.ready?'Ready for verification':item.evidenceState?.quarantined?'Scanning in progress':'Missing evidence'}</div></div>${reviewerControls}</article>`;
      }).join('')||`<div class="empty">${canApprove?'No approval requests are waiting for your review.':'No submitted requests are waiting for independent review.'}</div>`;
      bindActions();
    }catch(error){list.innerHTML='<div class="empty">Approval queue could not be loaded for this account.<br><button class="request" data-action="retry">Try again</button></div>';notify(error.message);list.querySelector('[data-action="retry"]')?.addEventListener('click',load)}finally{if(refreshButton)refreshButton.disabled=false}
  };
  const bindActions=()=>{
    list.querySelectorAll('[data-action="approve"]').forEach(button=>button.addEventListener('click',async()=>{
      const card=button.closest('[data-approval-id]');
      const checks=Object.fromEntries([...card.querySelectorAll('[data-check]')].map(input=>[input.dataset.check,input.checked]));
      button.disabled=true;try{await api(`/api/v1/approvals/${card.dataset.approvalId}/decision`,{method:'POST',body:JSON.stringify({decision:'approved',checks})});notify('Approval recorded and the issue was closed.');await load()}catch(error){notify(error.message);button.disabled=false}
    }));
    list.querySelectorAll('[data-approval-id]').forEach(card=>card.querySelectorAll('[data-check]').forEach(input=>input.addEventListener('change',()=>{const approve=card.querySelector('[data-action="approve"]');if(approve)approve.disabled=[...card.querySelectorAll('[data-check]')].some(item=>!item.checked)})));
    list.querySelectorAll('[data-action="reject"]').forEach(button=>button.addEventListener('click',async()=>{
      const comment=window.prompt('Explain what needs to change before approval:','Please attach the missing evidence or clarify the acceptance criteria.');
      if(!comment?.trim())return;
      button.disabled=true;try{await api(`/api/v1/approvals/${button.closest('[data-approval-id]').dataset.approvalId}/decision`,{method:'POST',body:JSON.stringify({decision:'rejected',comment})});notify('Changes requested and recorded in the audit log.');await load()}catch(error){notify(error.message);button.disabled=false}
    }));
  };
  switchButton?.addEventListener('click',async()=>{switchButton.disabled=true;try{const response=await fetch('/api/v1/auth/demo-login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({email:'daniel@cleartrack.demo'})});if(!response.ok)throw new Error('Could not switch to the reviewer account.');localStorage.setItem('cleartrack.demoEmail','daniel@cleartrack.demo');location.hash='#approvals';location.reload()}catch(error){notify(error.message);switchButton.disabled=false}});
  refreshButton?.addEventListener('click',load);
  await load();
}
