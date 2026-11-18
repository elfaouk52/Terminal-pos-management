import React,{useState} from 'react';
import {CustodyRequest,Device,Event,Identity,State,actions} from './engine';
const fmt=(value:string)=>new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'});
export function canDecide(r:CustodyRequest,identity:Identity|null){return r.status==='pending'&&!!identity?.id&&['DeviceManagers','OperationsManagers'].includes(identity.role||'')&&identity.id!==r.actorId&&identity.role!==r.role}
export function requestStatus(s:State,e:Event){return s.requests?.find(r=>r.id===e.requestId)?.status||(e.repAfter?'Profile audit — no custody change':'Legacy — manual review')}
export function movementRows(s:State,location:(d:Device)=>string){return [['Time UTC','TID','Event','Phase','Previous serial','Proposed / applied serial','From','Proposed / applied destination','Note','Actor','Actor ID','Actor role','Request ID','Request status','Requested by','Decision by','Decision role','Decision time UTC','Decision reason','Previous representative profile','New representative profile'],...s.events.map(e=>{const r=s.requests?.find(r=>r.id===e.requestId);return [e.at,e.tid,e.action,e.phase||(e.repAfter?'profile':'legacy'),e.before?.serial,e.after.serial,e.before?location(e.before):'Bank',location(e.after),e.note,e.actor,e.actorId,e.actorRole,e.requestId,requestStatus(s,e),r?.actor,r?.decision?.actor,r?.decision?.role,r?.decision?.at,r?.decision?.reason,e.repBefore?JSON.stringify(e.repBefore):'',e.repAfter?JSON.stringify(e.repAfter):'']})]}
export default function RequestPanel({requests,identity,busy,location,decide,viewDevice}:{requests:CustodyRequest[];identity:Identity|null;busy:boolean;location:(d:Device)=>string;decide:(command:any)=>unknown;viewDevice:(id:string)=>void}){
 const [reasons,setReasons]=useState<Record<string,string>>({});
 return <div className="timeline">{requests.map(r=><article className={'requestcard approval '+r.status} key={r.id}>
 <h3>{r.command.type==='intake'?'Bank intake':actions[r.command.action]} · {r.status}</h3>
 <p>Requested by {r.actor} · {r.role} · {fmt(r.at)}</p><p>{r.command.note}</p>
 {r.changes.map(c=><div key={c.after.id}><button className="textbutton" onClick={()=>viewDevice(c.after.id)}>{c.after.tid}</button> · {c.before?location(c.before):'New intake'} → {location(c.after)}<small>Serial: {c.after.serial} · Screen: {c.after.condition.screen} · Charger: {c.after.condition.charger?'Included':'Missing'}</small></div>)}
 {r.status==='pending'&&<p className="pendingmark">● Awaiting the other manager — confirmed custody unchanged</p>}
 {r.decision&&<p>Decision: {r.decision.actor} · {r.decision.role} · {fmt(r.decision.at)}<br/>Reason: {r.decision.reason||'Approved'}</p>}
 {canDecide(r,identity)&&<div><label>Decision note (required for rejection)<textarea aria-label={'Decision reason '+r.id} maxLength={1500} value={reasons[r.id]||''} onChange={e=>setReasons({...reasons,[r.id]:e.target.value})}/></label><button disabled={busy} onClick={()=>decide({type:'approve',requestId:r.id,reason:reasons[r.id]||''})}>Approve and apply</button><button disabled={busy||!reasons[r.id]?.trim()} onClick={()=>decide({type:'reject',requestId:r.id,reason:reasons[r.id]})}>Reject</button></div>}
 </article>)}{!requests.length&&<div className="empty">No requests in this status</div>}</div>
}
