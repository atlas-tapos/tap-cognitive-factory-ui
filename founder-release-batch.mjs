import {canonical,digest,makePackets,validateManifest} from './release-protocol.mjs';
const POLICY={space_id:'5jwb2in8ew9peems',app_id:'default'};
const fail=m=>{throw Error(m);};
export async function validateReleaseReview(rows,now=Date.now()){
 if(!Array.isArray(rows)||!rows.length||rows.length>20)fail('bounded_release_requests_required');
 const manifest=rows[0]?.packet_json?.input?.command?.data?.manifest;
 const binding=await validateManifest(manifest,POLICY),packets=await makePackets(manifest,POLICY);
 if(rows.length!==packets.length)fail('all_manifest_requests_required');
 const ids=new Set(),steps=new Set();
 for(const r of rows){
  const p=r?.packet_json?.input,d=p?.command?.data;
  if(!/^[a-f0-9-]{36}$/.test(r.id)||ids.has(r.id))fail('duplicate_or_invalid_request');ids.add(r.id);
  if(r.state!=='proposed'||!(Date.parse(r.expires_at)>now))fail('fresh_proposed_requests_required');
  if(await digest(r.packet_json)!==r.request_sha256)fail('request_integrity_failed');
  if(canonical(d?.manifest)!==canonical(manifest)||!Number.isInteger(d?.step)||!packets[d.step]||steps.has(d.step))fail('same_exact_release_required');
  if(canonical(p)!==canonical(packets[d.step])||r.request_key!==p.request_key)fail('exact_release_packet_required');steps.add(d.step);
 }
 return {manifest,binding,rows:[...rows].sort((a,b)=>a.packet_json.input.command.data.step-b.packet_json.input.command.data.step)};
}
export async function approveReleaseReview(review,api,now=Date.now()){
 // Re-read every request before the first decision; never approve an altered set.
 const fresh=[];for(const row of review.rows){const out=await api('review',{request_id:row.id});if(out.request?.request_sha256!==row.request_sha256)fail('request_changed_requires_new_review');fresh.push(out.request);}
 const checked=await validateReleaseReview(fresh,now),receipts=[];
 for(const r of checked.rows){
  const out=await api('approve',{request_id:r.id,request_sha256:r.request_sha256,risk_accepted:true});
  if(out.state!=='approved'||out.request_sha256!==r.request_sha256||!out.correlation_id)fail('approval_receipt_not_verified');
  receipts.push({request_id:r.id,request_sha256:r.request_sha256,receipt:out.correlation_id});
 }
 return receipts;
}
