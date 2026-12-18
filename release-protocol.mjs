/** Event Studio only. Candidate: no provider calls, credentials or grants. */
export const VERSION='event-studio-source-release-v1';
export const CAPABILITY='taskade.action.mcp.write_file.v2';
export const COST_EVIDENCE='https://github.com/atlas-tapos/tap-app-factory/pull/57#issuecomment-7304602097';
export const COST=Object.freeze({money:'not_used',taskade_ai_credits:'not_used',tokens:'not_used',cost_status:'verified_unmetered'});
const HASH=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/,KEY=/^[a-z0-9][a-z0-9-]{2,100}$/;
const fail=message=>{throw new Error(message);};
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const fields=(v,keys)=>{if(!object(v)||Object.keys(v).some(k=>!keys.includes(k))||keys.some(k=>!(k in v)))fail('unsupported_or_missing_fields');};
const text=(v,max=2000)=>{if(typeof v!=='string'||!v.trim()||v.length>max||v.includes('\0'))fail('invalid_text');};
const equal=(a,b)=>canonical(a)===canonical(b);
export function canonical(v){
 return JSON.stringify(Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):v);
}
export async function sha256(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
export const digest=v=>sha256(canonical(v));
export const requestDigest=payload=>digest({operation:'mcp.write_file',payload,path_params:{},query:{}});
function url(s){text(s);if(!/^https:\/\/[^@\s]+$/.test(s))fail('https_source_required');}
function path(p){text(p,300);if(!/^app\/(src|public)\/[A-Za-z0-9_./-]+$/.test(p)||p.split('/').some(x=>x==='.'||x==='..'||!x)||/\.(env|pem|key|p12|pfx)$/.test(p))fail('source_path_not_allowed');}
export function validateManifestShape(m,policy){
 fields(policy,['space_id','app_id']);text(policy.app_id,150);
 fields(m,['schema','release_key','source_commit','target','steps','publication','cost','source_refs']);
 if(m.schema!==VERSION||!KEY.test(m.release_key)||!COMMIT.test(m.source_commit))fail('invalid_release_identity');
 fields(m.target,['spaceId','appId']);
 if(m.target.spaceId!=='5jwb2in8ew9peems'||m.target.spaceId!==policy.space_id||m.target.appId!==policy.app_id)fail('foreign_app_or_space');
 if(!Array.isArray(m.steps)||m.steps.length<1||m.steps.length>20)fail('bounded_steps_required');
 const keys=new Set(),hashes=new Set(),latest=new Map();
 for(const step of m.steps){
  fields(step,['key','payload','before_sha256','after_sha256','request_sha256']);
  if(!KEY.test(step.key)||keys.has(step.key))fail('duplicate_or_invalid_step');keys.add(step.key);
  if(!HASH.test(step.after_sha256)||!HASH.test(step.request_sha256)||hashes.has(step.request_sha256))fail('invalid_or_duplicate_digest');hashes.add(step.request_sha256);
  const p=step.payload;
  if(p?.command==='create')fields(p,['spaceId','appId','path','command','fileText']);
  else if(p?.command==='str_replace')fields(p,['spaceId','appId','path','command','oldStr','newStr']);
  else fail('source_command_not_allowed');
  if(p.spaceId!==m.target.spaceId||p.appId!==m.target.appId)fail('foreign_step_target');path(p.path);
  if(p.command==='create'){if(step.before_sha256!==null)fail('create_requires_absence');text(p.fileText,1000000);}
  else{if(!HASH.test(step.before_sha256))fail('baseline_digest_required');text(p.oldStr,1000000);if(typeof p.newStr!=='string'||p.newStr.length>1000000||p.newStr.includes('\0'))fail('invalid_new_source');}
  if(latest.has(p.path)&&step.before_sha256!==latest.get(p.path))fail('broken_source_chain');latest.set(p.path,step.after_sha256);
 }
 fields(m.publication,['mode','audience','routes','rollback_ref','baseline_version']);
 if(m.publication.mode!=='manual'||m.publication.audience!=='public')fail('manual_public_event_release_only');
 text(m.publication.baseline_version,200);url(m.publication.rollback_ref);
 if(!Array.isArray(m.publication.routes)||!m.publication.routes.includes('/events')||!m.publication.routes.includes('/experiences')||!m.publication.routes.some(r=>/^\/events\/[a-z0-9-]+$/.test(r))||m.publication.routes.some(r=>!/^\/(events|experiences)(\/[a-z0-9-]+)?$/.test(r)))fail('verification_routes_required');
 if(!equal(m.cost,COST))fail('source_cost_not_verified_unmetered');
 if(!Array.isArray(m.source_refs)||m.source_refs.length<1||m.source_refs.length>20||!m.source_refs.includes(COST_EVIDENCE))fail('cost_evidence_required');m.source_refs.forEach(url);
 if(canonical(m).length>1500000)fail('release_too_large');
 return m;
}
export async function validateManifest(m,policy){
 validateManifestShape(m,policy);
 for(const step of m.steps){
  if(await requestDigest(step.payload)!==step.request_sha256)fail('provider_request_digest_mismatch');
  if(step.payload.command==='create'&&await sha256(step.payload.fileText)!==step.after_sha256)fail('created_source_digest_mismatch');
 }
 return {manifest_sha256:await digest(m),request_key:'event-studio-release-'+(await digest(m)).slice(0,24)};
}
export async function verifyStepSource(step,current){
 if(step.payload.command==='create'){if(current!==null)fail('file_already_exists');return step.payload.fileText;}
 if(typeof current!=='string'||await sha256(current)!==step.before_sha256)fail('stale_provider_source');
 const p=step.payload;if(current.split(p.oldStr).length!==2)fail('replacement_must_match_once');
 const next=current.replace(p.oldStr,p.newStr);
 if(await sha256(next)!==step.after_sha256)fail('result_source_digest_mismatch');return next;
}
export async function makePackets(manifest,policy){
 const binding=await validateManifest(manifest,policy);
 return manifest.steps.map((s,i)=>({request_key:binding.request_key+'-'+(i+1),command:{kind:'issue_event_studio_source_approval',data:{release_commit:manifest.source_commit,request_sha256:s.request_sha256,unmetered_evidence_url:COST_EVIDENCE,manifest,step:i}},business_outcome:'Event Studio release '+manifest.release_key+', source '+(i+1)+' of '+manifest.steps.length,reason:'Exact source change in existing Collective app: '+s.payload.path,risks:['Source save rebuilds the app; verify Manual Publishing and review all pending changes before public Update.'],tradeoffs:['Source approval does not open RSVP, book a venue, send invitations or authorize spending.'],opportunity:'Publish the approved event page through the existing Event Studio.',rollback:'Retain '+manifest.publication.baseline_version+'. Stop on drift, expiry or uncertain provider outcome; reconcile receipts before retry.',verification:'Read back source and provider compile, then verify branded detail, Events, Experiences and the relevant Community listing.',evidence_refs:manifest.source_refs,cost:{...COST}}));
}
export function validateDynamicCommand(command,policy){
 if(command.kind!=='issue_event_studio_source_approval'||command.work_order_id!==undefined)fail('source_approval_kind_required');
 const d=command.data;fields(d,['release_commit','request_sha256','unmetered_evidence_url','manifest','step']);validateManifestShape(d.manifest,policy);
 if(!Number.isInteger(d.step)||!d.manifest.steps[d.step]||d.release_commit!==d.manifest.source_commit||d.request_sha256!==d.manifest.steps[d.step].request_sha256||d.unmetered_evidence_url!==COST_EVIDENCE)fail('exact_manifest_step_required');return d;
}
export async function makeRenewal(manifest,policy,minutes=30){
 if(!Number.isInteger(minutes)||minutes<1||minutes>30)fail('bounded_renewal_required');
 const binding=await validateManifest(manifest,policy),packets=await makePackets(manifest,policy);
 return {scope_type:VERSION,...binding,minutes,manifest,packet_hashes:Object.fromEntries(await Promise.all(packets.map(async p=>[p.request_key,await digest(p)])))};
}
export async function validateRenewal(p,policy){
 fields(p,['scope_type','manifest_sha256','request_key','minutes','manifest','packet_hashes']);
 if(p.scope_type!==VERSION||!equal(p,await makeRenewal(p.manifest,policy,p.minutes)))fail('renewal_manifest_mismatch');return p;
}
export async function dynamicRelayCheck(capability,args,request,scope,founderId,policy,now=Date.now()){
 try{
  if(scope?.scope_type!==VERSION||scope.renewed_by!=='founder:'+founderId||!(Date.parse(scope.expires_at)>now))fail('authenticated_release_renewal_required');
  await validateManifest(scope.manifest,policy);
  const renewal=await makeRenewal(scope.manifest,policy,30);
  if(scope.manifest_sha256!==renewal.manifest_sha256||scope.request_key!==renewal.request_key||!equal(scope.packet_hashes,renewal.packet_hashes))fail('stored_release_scope_mismatch');
  if(!['tpb.founder_admin.propose.v1','tpb.founder_admin.receipt.v1','tpb.founder_admin.execute.v1'].includes(capability))fail('relay_capability_not_allowed');
  const key=args.packet?.request_key??request?.request_key;
  if(!Object.hasOwn(scope.packet_hashes,key))fail('release_proposal_not_pinned');
  const hash=args.packet?await digest(args.packet):request.input_sha256;
  if(hash!==scope.packet_hashes[key])fail('release_packet_mismatch');
  if(capability==='tpb.founder_admin.execute.v1'){
   if(request.request_sha256!==args.request_sha256)fail('request_hash_mismatch');
   if(request.decided_by!=='founder:'+founderId||!['approved','executed'].includes(request.state))fail('founder_approval_required');
   if(request.state==='approved'&&!(Date.parse(request.expires_at)>now))fail('request_expired');
  }
  return null;
 }catch(e){return e.message;}
}
