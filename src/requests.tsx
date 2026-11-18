import React,{useState} from 'react';
import {CustodyRequest,Device,Event,Identity,State,actions} from './engine';
const fmt=(value:string)=>new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'});
type Change=CustodyRequest['changes'][number];
export const itemStatus=(r:CustodyRequest,c:Change)=>c.status??r.status;
export function canDecide(r:CustodyRequest,identity:Identity|null){
 return r.changes.some(c=>itemStatus(r,c)==='pending')&&!!identity?.id&&['FinanceManagers','OperationsManagers'].includes(identity.role||'')&&identity.id!==r.actorId;
}
function matchChange(s:State,e:Event){
 const request=s.requests?.find(r=>r.id===e.requestId);
 return {request,change:request?.changes.find(c=>c.after.id===e.device)};
}
export function requestStatus(s:State,e:Event){
 const {request,change}=matchChange(s,e);
 return request&&change?itemStatus(request,change):e.repAfter?'Profile audit — no custody change':'Legacy — manual review';
}
export function movementRows(s:State,location:(d:Device)=>string){
 const header=['Time UTC','TID','Event','Phase','Previous serial','Proposed / applied serial','From','Proposed / applied destination','Note','Actor','Actor ID','Actor role','Request ID','Request status','Requested by','Decision by','Decision role','Decision time UTC','Decision reason','Previous representative profile','New representative profile','Actor code','Requester code','Decision code'];
 return [header,...s.events.map(e=>{
  const {request,change}=matchChange(s,e);
  const decision=change?.decision??request?.decision;
  return [e.at,e.tid,e.action,e.phase||(e.repAfter?'profile':'legacy'),e.before?.serial,e.after.serial,e.before?location(e.before):'Bank',location(e.after),e.note,e.actor,e.actorId,e.actorRole,e.requestId,requestStatus(s,e),request?.actor,decision?.actor,decision?.role,decision?.at,decision?.reason,e.repBefore?JSON.stringify(e.repBefore):'',e.repAfter?JSON.stringify(e.repAfter):'',e.actorCode,request?.actorCode,decision?.actorCode];
 })];
}
type PanelProps={requests:CustodyRequest[];filter?:string;identity:Identity|null;busy:boolean;location:(d:Device)=>string;decide:(command:any)=>unknown;viewDevice:(id:string)=>void};
export default function RequestPanel({requests,filter='all',identity,busy,location,decide,viewDevice}:PanelProps){
 const [selected,setSelected]=useState<string[]>([]),[reason,setReason]=useState('');
 const rows=requests.flatMap(r=>r.changes.filter(c=>filter==='all'||itemStatus(r,c)===filter).map(c=>({r,c,key:r.id+'/'+c.after.id,status:itemStatus(r,c)})));
 const eligible=rows.filter(({r,status})=>status==='pending'&&canDecide(r,identity));
 const chosen=eligible.filter(x=>selected.includes(x.key));
 async function submit(type:'approve'|'reject'){
  const grouped=new Map<string,string[]>();
  for(const {r,c} of chosen)grouped.set(r.id,[...(grouped.get(r.id)||[]),c.after.id]);
  const selections=Array.from(grouped,([requestId,deviceIds])=>({requestId,deviceIds}));
  if(await decide({type,selections,reason})){setSelected([]);setReason('')}
 }
 return <div className="timeline">{eligible.length>0&&<section className="requestcard">
 <label><input type="checkbox" disabled={busy} checked={chosen.length===eligible.length} onChange={e=>setSelected(e.target.checked?eligible.map(row=>row.key):[])}/> Select all eligible devices ({eligible.length})</label>
 <label>Decision note (required for rejection)<textarea maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <button disabled={busy||!chosen.length} onClick={()=>submit('approve')}>Approve and apply ({chosen.length})</button>
 <button disabled={busy||!chosen.length||!reason.trim()} onClick={()=>submit('reject')}>Reject</button>
 </section>}
 {rows.map(({r,c,key,status})=>{const decision=c.decision??r.decision;return <article className={'requestcard approval '+status} key={key}>
 {status==='pending'&&canDecide(r,identity)&&<label><input type="checkbox" disabled={busy} checked={selected.includes(key)} onChange={e=>setSelected(e.target.checked?[...selected,key]:selected.filter(id=>id!==key))}/> Select {c.after.tid}</label>}
 <h3>{r.command.type==='intake'?'Bank intake':actions[r.command.action]} · {status}</h3>
 <p>Requested by {r.actor} · {r.actorCode||'Code not recorded'} · {fmt(r.at)}</p>
 <button className="textbutton" onClick={()=>viewDevice(c.after.id)}>{c.after.tid}</button> · {c.before?location(c.before):'New intake'} → {location(c.after)}
 <small>Serial: {c.after.serial} · Screen: {c.after.condition.screen} · Charger: {c.after.condition.charger?'Included':'Missing'}</small><p>{r.command.note}</p>
 {status==='pending'&&<span className="pendingmark">● Awaiting Finance or Operations approval — confirmed custody unchanged</span>}
 {decision&&<p>Decision: {decision.actor} · {decision.actorCode||'Code not recorded'} · {decision.role} · {fmt(decision.at)}<br/>{decision.reason}</p>}
 </article>})}{!rows.length&&<div className="empty">No requests in this status</div>}</div>
}
