const ENDPOINT='https://naffdaxyizjbqcwkawju.supabase.co/functions/v1/tap-reliability/founder-admin';
const $=id=>document.getElementById(id);
// UX identity pin, verified against founder_admin_config on 2026-12-18.
// The server remains authoritative for every review, decision and renewal.
const FOUNDER_ACCOUNT={id:'bf4781a2-6351-4dee-83db-fcb468f7b7dd',email:'tphelps@taphelps.net'};
let accessToken=null,config=null,reviewed=null,busy=false,resumeRequestAfterSignIn=false;
const recoveryMode=new URL(location.href).searchParams.get('recovery')==='elevenlabs';
// v9: founder-only, bounded renewal of the existing TPB proposer for the single Package 2 release request.
const RENEW={request_key:'north-star-package-2-heartbeat-admin-write-20261124',manifest_sha256:'e23fb9aa60e64eb406fb661d97613e865346a7457650a5997c39a3dff323c032',minutes:60};
const renewalKey=new URL(location.href).searchParams.get('renew');
const eventStudioRenewal=renewalKey==='event-studio-release';
const studioRenewal=renewalKey==='event-studio-pr57';
const builderRenewal=renewalKey==='builder-build-1';
const providerRenewal=renewalKey==='provider-onboarding';
const trinityRenewal=renewalKey==='trinity-tpb-draft';
const jtyRenewal=renewalKey==='jty-north-star-export';
const jtyV1Renewal=renewalKey==='jty-v1-private-qa';
const renewMode=eventStudioRenewal||jtyV1Renewal||jtyRenewal||trinityRenewal||providerRenewal||builderRenewal||studioRenewal||renewalKey==='north-star-package-2';
let renewalPacket=jtyV1Renewal?Object.freeze({"request_key":"jty-v1-private-qa-48b2994f279c6bf1","manifest_sha256":"48b2994f279c6bf106b8e135747dabdaf6fed63a4cdcb6823a7afd0eb08d92b8","minutes":30}):jtyRenewal?Object.freeze({"request_key":"jty-north-star-export-d0df4374f90ee4bf","manifest_sha256":"d0df4374f90ee4bf965e8f1fe759e26095b40c8e6caf817d613be3bd4ac2ea26","minutes":30}):trinityRenewal?Object.freeze({"request_key":"trinity-tpb-draft-76899af81cfef146","manifest_sha256":"76899af81cfef14618da84fe23acb123310053c22e9f9c3374925f4035ba5938","minutes":30}):providerRenewal?Object.freeze({request_key:'app-factory-provider-onboarding-v1',manifest_sha256:'6a721de1b661b6cd1105a9e95e45fce2f7935db42d0510cc7853ba76a74660a5',minutes:30}):builderRenewal?Object.freeze({"request_key":"builder-build1-43a52fd49dec518b","manifest_sha256":"43a52fd49dec518b555d17c112ec034961b06a0543442c4b0e89966ac6df6774","minutes":30}):studioRenewal?Object.freeze({"request_key":"event-studio-pr57-4645703a17d7801d","manifest_sha256":"4645703a17d7801da6292f63a7ffd0b4c15f40bca7fd6f96ca4ae5e4586360ef","minutes":30}):RENEW;
const show=message=>{$('status').textContent=message;};
function disable(value){busy=value;for(const el of document.querySelectorAll('button'))el.disabled=value;}
async function configuration(){
 if(!config){const r=await fetch(ENDPOINT,{cache:'no-store'});if(!r.ok)throw Error('Founder administration is not available.');config=await r.json();}
 return config;
}
async function api(action,extra={}){
 const r=await fetch(ENDPOINT,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+accessToken},body:JSON.stringify({operation:'founder_admin',action,...extra}),cache:'no-store'}),out=await r.json();
 if(!r.ok)throw Error(out.error||'Administrative request failed.');return out;
}
function field(label,value){
 const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;
 dd.textContent=Array.isArray(value)?value.join('\n'):String(value);$('facts').append(dt,dd);
}
async function load(){
 $('approve').textContent='Approve this request';$('reject').hidden=false;$('revoke').hidden=false;
 if($('risk-summary'))$('risk-summary').textContent='I reviewed the exact change, risks, tradeoffs, rollback, and verification. I accept the stated risk for this request only.';
 reviewed=null;$('decision').hidden=true;$('risk-accepted').checked=false;
 const id=$('request-id').value.trim(),out=await api('review',{request_id:id}),r=out.request,p=r.packet_json.input;
 reviewed={id:r.id,hash:r.request_sha256};
 $('outcome').textContent=p.business_outcome;$('reason').textContent=p.reason;$('facts').replaceChildren();
 for(const [label,value]of [['Action',p.command.kind],['Current decision',r.state],['Risks',p.risks],['Tradeoffs',p.tradeoffs],['Opportunity',p.opportunity],['Rollback',p.rollback],['Verification',p.verification],['Cost',p.cost.cost_status]])field(label,value);
 $('exact-packet').textContent=JSON.stringify({request_sha256:r.request_sha256,current:r.packet_json.before,proposed:p.command,supersedes:p.supersedes||null},null,2);
 $('expiry').textContent='Request expires: '+new Date(r.expires_at).toLocaleString()+'. Approved actions expire within 15 minutes.';
 $('decision').hidden=false;show('Review loaded. No administrative action has been executed.');
}

async function loadRecovery(){
 const out=await api('recovery_review');
 if(out.state==='executed'){show('Recovery receipt already exists: '+out.receipt.correlation_id+'. Codex will verify it.');return;}
 reviewed={id:out.request_id,hash:out.request_sha256};
 $('load-request').hidden=true;$('decision').hidden=false;$('risk-accepted').checked=false;
 $('outcome').textContent='Confirm the existing ElevenLabs recovery transaction';
 $('reason').textContent='Restore the original binding for at most 15 minutes and issue one exact catalog approval. Existing founder scope authorization remains unchanged.';
 $('facts').replaceChildren();
 for(const [label,value]of [['Acting agent',out.details.reference.agent_id],['Target',out.details.reference.target_system],['Operation',out.details.reference.capability_id],['Effects',out.details.effects],['Excluded',out.details.excluded]])field(label,value);
 $('exact-packet').textContent=JSON.stringify({request_sha256:out.request_sha256,details:out.details,before:out.before},null,2);
 $('expiry').textContent='This exact transaction expires '+new Date(out.provider_onboarding_scope?.expires_at??out.expires_at).toLocaleString()+'. No credential is displayed or rotated.';
 $('approve').textContent='Confirm recovery transaction';$('reject').hidden=true;$('revoke').hidden=true;
 show('Founder identity verified. Review the exact transaction, then confirm once.');
}

function loadRenewal(){
 if($('risk-summary'))$('risk-summary').textContent='I reviewed the exact change, risks, tradeoffs, rollback, and verification. I accept the stated risk for this request only.';
 if(eventStudioRenewal&&!renewalPacket?.scope_type){
  $('load-request').hidden=true;$('decision').hidden=true;show('Load the exact Event Studio release manifest prepared by TPB. Loading does not approve or publish it.');
  if(!$('event-studio-manifest')){
   const label=document.createElement('label');label.textContent='Exact Event Studio release manifest JSON';
   const input=document.createElement('textarea');input.id='event-studio-manifest';input.rows=12;label.append(input);
   const button=document.createElement('button');button.type='button';button.textContent='Review release manifest';
   button.addEventListener('click',()=>run(async()=>{const m=JSON.parse(input.value);const protocol=await import('./release-protocol.mjs');renewalPacket=await protocol.makeRenewal(m,{space_id:'5jwb2in8ew9peems',app_id:'default'});input.value='';label.remove();button.remove();loadRenewal();}));
   $('review').append(label,button);
  }return;
 }

 reviewed={renew:true};$('load-request').hidden=true;$('decision').hidden=false;$('risk-accepted').checked=false;
 $('outcome').textContent=eventStudioRenewal?'Open exact Event Studio release '+renewalPacket.manifest.release_key:jtyV1Renewal?'Open the Journey To You V1 private QA source review window':jtyRenewal?'Open the JTY North Star export review window':trinityRenewal?'Open the Trinity draft review window':providerRenewal?'Open the provider onboarding review window':builderRenewal?'Open the private Builder Portal release for review':studioRenewal?'Renew the existing TPB proposer for Event Studio PR #57':'Renew the existing TPB proposer for one Package 2 release request';
 $('reason').textContent=eventStudioRenewal?'Open a 30-minute proposal window for this exact existing-app manifest. Review and approve each request separately; this renewal does not publish, open RSVP or authorize spending.':jtyV1Renewal?'Open a 30-minute window for seven exact source-save proposals in the existing private JTY QA app only. Every source save requires separate authenticated approval. Confirm Manual Publishing. No native import, media upload, production write, publishing or spend is authorized by this window.':jtyRenewal?'Open a 30-minute window for one exact Journey To You archive correction. It still requires your separate authenticated decision. Confirm Manual Publishing before the source save. This window grants no general source-write or publishing permission.':trinityRenewal?'Open a 30-minute window for five exact Trinity draft saves. Each save still requires your own authenticated decision. This window does not publish Trinity.':providerRenewal?'Open a 30-minute window for TPB to submit provider onboarding requests. Review and approve each exact request separately before disabled routes may be staged.':builderRenewal?'Open a 30-minute window for two Builder Portal source proposals. Each edit requires your own authenticated review and decision before it can run.':studioRenewal?'Open a 30-minute window for the eight pinned Collective source requests. Each request still needs its own authenticated founder decision.':'The same proposer authorization (no new token) may propose and execute only this request key for at most 60 minutes. You still review and approve the request itself separately.';
 $('facts').replaceChildren();
 for(const [label,value]of [['Request key',renewalPacket.request_key],['Release manifest SHA-256',renewalPacket.manifest_sha256],['Window (minutes)',String(renewalPacket.minutes)],['Excluded',['Provider credentials','Deployments','Other administrative requests','Work-order changes']]])field(label,value);
 $('exact-packet').textContent=JSON.stringify(renewalPacket,null,2);$('expiry').textContent='Renewal ends '+renewalPacket.minutes+' minutes after confirmation.';
 $('approve').textContent='Confirm bounded renewal';$('reject').hidden=true;$('revoke').hidden=true;
 show('Founder identity verified. Review the exact renewal, then confirm once.');
}

function requestControls(){
 $('load-request').hidden=false;$('decision').hidden=true;
 $('approve').textContent='Approve this request';$('reject').hidden=false;$('revoke').hidden=false;$('risk-accepted').checked=false;
 if(eventStudioRenewal)batchControls();
}
function batchControls(){
 if($('release-batch-form'))return;
 const form=document.createElement('form');form.id='release-batch-form';
 const label=document.createElement('label');label.textContent='Release request references (all edits in one manifest)';
 const input=document.createElement('textarea');input.id='release-request-ids';input.rows=4;label.append(input);
 const button=document.createElement('button');button.type='submit';button.textContent='Review all release edits together';
 form.append(label,button);form.addEventListener('submit',event=>{event.preventDefault();run(loadBatch);});$('review').append(form);
}
async function loadBatch(){
 reviewed=null;$('decision').hidden=true;$('risk-accepted').checked=false;
 const ids=$('release-request-ids').value.trim().split(/[\s,]+/);
 if(!ids.length||ids.length>20||ids.some(id=>! /^[a-f0-9-]{36}$/.test(id))||new Set(ids).size!==ids.length)throw Error('Enter the exact unique request references prepared by TPB.');
 const rows=[];for(const id of ids)rows.push((await api('review',{request_id:id})).request);
 const module=await import('./founder-release-batch.mjs'),batch=await module.validateReleaseReview(rows);
 reviewed={batch};$('outcome').textContent='Review '+rows.length+' exact edits: '+batch.manifest.release_key;
 $('reason').textContent='One confirmation records a separate approval and receipt for each displayed edit. This does not execute edits or publish the app. A failed request stops the sequence; any earlier recorded decisions remain visible in the audit.';
 $('facts').replaceChildren();
 field('Release manifest SHA-256',batch.binding.manifest_sha256);field('Target',batch.manifest.target.spaceId+' / '+batch.manifest.target.appId);
 field('Edits',batch.rows.map(r=>r.packet_json.input.reason));field('Restrictions','Manual Publishing; no RSVP release, booking, send, spending or Taskade AI.');
 field('Rollback',batch.manifest.publication.baseline_version);field('Verification',batch.manifest.publication.routes);
 $('exact-packet').textContent=JSON.stringify(batch.rows.map(r=>({request_id:r.id,request_sha256:r.request_sha256,current:r.packet_json.before,proposed:r.packet_json.input})),null,2);
 $('expiry').textContent='Each decision expires within 15 minutes. Every source write still requires its own verification and one-use execution approval.';
 if($('risk-summary'))$('risk-summary').textContent='I reviewed every exact edit, risk, tradeoff, rollback and verification shown above. I approve this displayed release set only.';
 $('approve').textContent='Approve all '+rows.length+' exact edits';$('reject').hidden=true;$('revoke').hidden=true;$('decision').hidden=false;
 show('All exact release edits reviewed. No decision or provider action has executed.');
}
async function run(fn){
 if(busy)return;disable(true);
 try{await fn();}catch(e){
  if(e.message==='founder_identity_required'){
   accessToken=null;reviewed=null;$('review').hidden=true;$('decision').hidden=true;$('login').hidden=false;$('risk-accepted').checked=false;
   $('code-email').value=FOUNDER_ACCOUNT.email;
   show('This sign-in is not the registered founder account. Sign in as '+FOUNDER_ACCOUNT.email+'. The prepared manifest is retained. No approval or renewal was recorded.');
  }else if(e.message==='recent_founder_sign_in_required'){
   resumeRequestAfterSignIn=true;accessToken=null;reviewed=null;
   $('review').hidden=true;$('decision').hidden=true;$('login').hidden=false;$('risk-accepted').checked=false;
   show('A fresh founder sign-in is required. Your request reference is preserved; signing in resumes its review. No approval was submitted.');
  }else if(e.message==='proposer_not_expired_no_renewal'){
   reviewed=null;requestControls();
   show('The existing proposer window is still active. No renewal is needed. Load the exact request reference to continue.');
  }else show(e.message);
 }finally{disable(false);}
}
$('sign-in').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 const form=event.currentTarget,email=form.elements.email.value,password=form.elements.password.value;form.elements.password.value='';
 const c=await configuration(),r=await fetch(c.supabase_url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:c.publishable_key,'content-type':'application/json'},body:JSON.stringify({email,password})}),out=await r.json();
 if(!r.ok||!out.access_token)throw Error('Sign-in did not succeed. Verify your password or use email-code sign-in below.');
 await acceptSignIn(out);
});});
$('load-request').addEventListener('submit',event=>{event.preventDefault();run(load);});
for(const action of ['approve','reject','revoke'])$(action).addEventListener('click',()=>run(async()=>{
 if(!reviewed)throw Error('Review a request first.');
 if(action==='approve'&&!$('risk-accepted').checked)throw Error('Confirm your review and risk acceptance first.');
 if(reviewed.batch){
  if(action!=='approve')throw Error('Review individual requests to reject or revoke them.');
  const batch=reviewed.batch;reviewed=null;$('decision').hidden=true;
  try{const module=await import('./founder-release-batch.mjs'),receipts=await module.approveReleaseReview(batch,api);show('Recorded '+receipts.length+' separate exact approvals. Receipts: '+receipts.map(r=>r.receipt).join(', ')+'. TPB must independently verify and execute each edit.');}
  catch(e){e.message='Combined approval stopped: '+e.message+'. Some decisions may already be recorded. TPB must reconcile every request before another attempt.';throw e;}
  return;
 }
 if(reviewed.renew){if(action!=='approve')throw Error('Only confirmation is available for this renewal.');const out=await api('renew_proposer',{packet:renewalPacket,risk_accepted:true});show('Renewal recorded until '+new Date(out.expires_at).toLocaleString()+'. Receipt: '+out.correlation_id+'.');reviewed=null;$('decision').hidden=true;if(jtyV1Renewal||jtyRenewal||eventStudioRenewal){if(eventStudioRenewal)batchControls();$('load-request').hidden=false;$('approve').textContent='Approve this request';$('reject').hidden=false;$('revoke').hidden=false;$('risk-accepted').checked=false;show('Renewal recorded until '+new Date(out.expires_at).toLocaleString()+'. Receipt: '+out.correlation_id+'. Keep this page open. Enter the exact request reference TPB provides to review the correction here.');}return;}
 const out=await api(recoveryMode&&action==='approve'?'recovery_confirm':action,{request_id:reviewed.id,request_sha256:reviewed.hash,...(action==='approve'?{risk_accepted:true}:{})});
 show(recoveryMode?'Recovery confirmed. Receipt: '+out.receipt.correlation_id+'. Codex will independently verify registration.':'Decision: '+out.state+'. Receipt: '+out.correlation_id+'. TPB must separately verify any execution.');
 reviewed=null;$('decision').hidden=true;
}));
$('sign-out').addEventListener('click',()=>run(async()=>{
 const token=accessToken;accessToken=null;reviewed=null;$('review').hidden=true;$('decision').hidden=true;$('login').hidden=false;
 if(token){const c=await configuration();const r=await fetch(c.supabase_url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:c.publishable_key,authorization:'Bearer '+token}});if(!r.ok)throw Error('Local access cleared. Server sign-out could not be verified.');}
 show('Signed out of this Founder Administration session.');
}));
window.addEventListener('pagehide',()=>{accessToken=null;reviewed=null;});
const candidate=new URL(location.href).searchParams.get('request_id');
if(candidate&&/^[0-9a-f-]{36}$/i.test(candidate))$('request-id').value=candidate;


async function acceptSignIn(out){
 if(!out.access_token)throw Error('Sign-in did not succeed. Request a fresh email code or verify your password.');
 if(out.user?.id!==FOUNDER_ACCOUNT.id||!out.user?.email_confirmed_at)throw Error('founder_identity_required');
 accessToken=out.access_token;/* Keep access in memory only; discard refresh token. */
 $('login').hidden=true;$('review').hidden=false;
 show('Signed in. Load the specific TPB request.');
 if(eventStudioRenewal&&$('release-request-ids')?.value?.trim()){
  resumeRequestAfterSignIn=false;requestControls();await loadBatch();
 }else if((resumeRequestAfterSignIn&&/^[0-9a-f-]{36}$/i.test($('request-id').value.trim()))||/^[0-9a-f-]{36}$/i.test($('request-id').value.trim())){
  resumeRequestAfterSignIn=false;requestControls();await load();
 }else if(renewMode)loadRenewal();else if(recoveryMode)await loadRecovery();
}
$('send-code').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 const email=$('code-email').value.trim();
 if(email.toLowerCase()!==FOUNDER_ACCOUNT.email)throw Error('founder_identity_required');
 if(!email)throw Error('Enter your existing founder account email.');
 const c=await configuration(),r=await fetch(c.supabase_url+'/auth/v1/otp',{method:'POST',headers:{apikey:c.publishable_key,'content-type':'application/json'},body:JSON.stringify({email,create_user:false})});
 if(!r.ok)throw Error('Email sign-in request failed. Wait before requesting another code.');
 $('verify-code').hidden=false;show('Check your email. Enter the sign-in code below yourself. Do not share it in chat. If the email contains only a link, do not use this code form.');
});});
$('verify-code').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 const email=$('code-email').value.trim(),token=$('email-code').value.trim();$('email-code').value='';
 if(!email||!/^\d{6,10}$/.test(token))throw Error('Enter the code from your email.');
 const c=await configuration(),r=await fetch(c.supabase_url+'/auth/v1/verify',{method:'POST',headers:{apikey:c.publishable_key,'content-type':'application/json'},body:JSON.stringify({email,token,type:'email'})}),out=await r.json();
 if(!r.ok)throw Error('Code sign-in failed. The code may have expired or already been used. Request a fresh code.');
 await acceptSignIn(out);
});});



// Correct account is visible before an email or password is submitted.
$('code-email').value=FOUNDER_ACCOUNT.email;
$('sign-in').elements.email.value=FOUNDER_ACCOUNT.email;
