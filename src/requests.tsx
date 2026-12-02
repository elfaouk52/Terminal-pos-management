import {ReceiptSummary} from './service-fields';
import {actorDisplay,ActorLabel} from './actor-display';
import {t,workspaceLocale} from './i18n';
import React,{useState} from 'react';
import {CustodyRequest,Device,Event,Identity,State,actions} from './engine';
import {mayDecideMovement} from './workflow-rules';
const fmt=(value:string)=>new Date(value).toLocaleString(workspaceLocale(),{timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'});
type Change=CustodyRequest['changes'][number];
export const itemStatus=(r:CustodyRequest,c:Change)=>c.status??r.status;
export function canDecide(r:CustodyRequest,identity:Identity|null,state?:State){
 return r.changes.some(c=>itemStatus(r,c)==='pending')&&mayDecideMovement(r,identity,state||{roleWorkflow:false});
}
function matchChange(s:State,e:Event){
 const request=s.requests?.find(r=>r.id===e.requestId);
 return {request,change:request?.changes.find(c=>c.after.id===e.device)};
}
export function requestStatus(s:State,e:Event){
 const {request,change}=matchChange(s,e);
 if(e.action==='Device identity correction')return 'approved';
 return request&&change?itemStatus(request,change):request&&e.phase?(e.phase==='requested'?'pending':e.phase):e.repAfter?'Profile audit — no custody change':'Legacy — manual review';
}
export function movementRows(s:State,location:(d:Device)=>string,events=s.events,translate=(label:string)=>label){
 const header=['Time UTC','TID','Event','Phase','Previous serial','Proposed / applied serial','From','Proposed / applied destination','Note','Actor','Actor ID','Actor role','Request ID','Request status','Requested by','Decision by','Decision role','Decision time UTC','Decision reason','Previous representative profile','New representative profile','Actor code','Requester code','Decision code'];
 return [header.map(translate),...events.map(e=>{
  const {request,change}=matchChange(s,e);
  const decision=change?.decision??request?.decision;
  const actor=actorDisplay(e,translate);
  const reviewer=decision&&actorDisplay(decision,translate);
  return [e.at,e.tid,translate(e.action),translate(e.phase||(e.repAfter?'profile':'legacy')),
   e.before?.serial,e.after.serial,e.before?location(e.before):translate('Bank'),location(e.after),
   e.note,actor.name,e.actorId,actor.role,e.requestId,translate(requestStatus(s,e)),
   request&&actorDisplay(request,translate).name,reviewer?.name,reviewer?.role,decision?.at,decision?.reason,
   e.repBefore?JSON.stringify(e.repBefore):'',e.repAfter?JSON.stringify(e.repAfter):'',e.actorCode,request?.actorCode,decision?.actorCode];
 })];
}
const categories=[['all','All types'],['maintenance','Maintenance'],['update','Device update'],['assign','Assign to representative'],['terminate','Return to bank'],['warehouse','Warehouse return'],['intake','Bank intake'],['other','Other']];
export function requestKind(command:CustodyRequest['command']){
 const action=command.action;
 if(['maintenance','repair','repairFailed'].includes(action))return 'maintenance';
 if(['lost','stolen','destroyed','reopen'].includes(action))return 'update';
 if(action==='inspect')return 'update';
 if(['assign','warehouse','terminate'].includes(action))return action;
 return command.type==='intake'?'intake':'other';
}
type PanelProps={requests:CustodyRequest[];state?:State;filter?:string;identity:Identity|null;busy:boolean;location:(d:Device)=>string;decide:(command:any)=>unknown;viewDevice:(id:string)=>void};
export default function RequestPanel({requests,state,filter='all',identity,busy,location,decide,viewDevice}:PanelProps){
 const [selected,setSelected]=useState<string[]>([]),[reason,setReason]=useState('');
 const [kind,setKind]=useState('all');
 const byStatus=requests.flatMap(r=>r.changes.filter(c=>filter==='all'||itemStatus(r,c)===filter).map(c=>({r,c,key:r.id+'/'+c.after.id,status:itemStatus(r,c)})));
 const rows=byStatus.filter(row=>kind==='all'||requestKind(row.r.command)===kind);
 const eligible=rows.filter(({r,status})=>status==='pending'&&canDecide(r,identity,state));
 const chosen=eligible.filter(x=>selected.includes(x.key));
 async function submit(type:'approve'|'reject'){
  const grouped=new Map<string,string[]>();
  for(const {r,c} of chosen)grouped.set(r.id,[...(grouped.get(r.id)||[]),c.after.id]);
  const selections=Array.from(grouped,([requestId,deviceIds])=>({requestId,deviceIds}));
  if(await decide({type,selections,reason})){setSelected([]);setReason('')}
 }
 return <div className="timeline"><div className="kind-filters" role="group" aria-label={t("Request type")}>{categories.map(([id,label])=><button key={id} aria-pressed={kind===id} onClick={()=>{setKind(id);setSelected([])}}>{t(label)} ({byStatus.filter(row=>id==='all'||requestKind(row.r.command)===id).length})</button>)}</div>{eligible.length>0&&<section className="requestcard">
 <label><input type="checkbox" disabled={busy} checked={chosen.length===eligible.length} onChange={e=>setSelected(e.target.checked?eligible.map(row=>row.key):[])}/> {t("Select all eligible devices (")}{eligible.length})</label>
 <label>{t("Decision note (required for rejection)")}<textarea maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 {!chosen.length&&<small>{t('Select at least one pending device to decide.')}</small>}
 <button disabled={busy||!chosen.length} onClick={()=>submit('approve')}>{t("Approve and apply (")}{chosen.length})</button>
 <button className="danger-outline" disabled={busy||!chosen.length||!reason.trim()} onClick={()=>submit('reject')}>{t("Reject")}</button>
 </section>}
 {rows.map(({r,c,key,status})=>{const decision=c.decision??r.decision;return <article className={'requestcard approval '+status} key={key}>
 {status==='pending'&&canDecide(r,identity,state)&&<label><input type="checkbox" disabled={busy} checked={selected.includes(key)} onChange={e=>setSelected(e.target.checked?[...selected,key]:selected.filter(id=>id!==key))}/> {t("Select")} {c.after.tid}</label>}
 <h3>{r.command.type==='intake'?(r.command.action?t('Bank intake')+' · '+t(actions[r.command.action]||''):t('Bank intake')):t(actions[r.command.action]||'')} · {t(status)}</h3>
 <p>{t("Requested by")} <ActorLabel record={r}/> · {t('Account code')}: {r.actorCode||t('Code not recorded')} · {fmt(r.at)}</p>
 <button className="textbutton" onClick={()=>viewDevice(c.after.id)}>{c.after.tid}</button> · {c.before?location(c.before):t('New intake')} → {location(c.after)}
 <small>{t("Serial:")} {c.after.serial} {t("· Screen:")} {t(c.after.condition.screen)} {t("· Charger:")} {c.after.condition.charger?t('Included'):t('Missing')}</small><p>{t(r.command.note||'')}</p>{['repair','repairFailed'].includes(r.command.action)&&<ReceiptSummary receipt={c.after.service?.receipt}/>}
 {status==='pending'&&!state?.roleWorkflow&&<span className="pendingmark">{t("● Awaiting Finance or Operations approval — confirmed custody unchanged")}</span>}
 {decision&&<p>{t("Decision:")} <ActorLabel record={decision}/> · {t('Account code')}: {decision.actorCode||t('Code not recorded')} · {fmt(decision.at)}<br/>{decision.reason}</p>}
 </article>})}{!rows.length&&<div className="empty">{t("No requests in this status")}</div>}</div>
}
