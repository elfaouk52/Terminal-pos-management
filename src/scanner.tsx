import {ServiceDate,ServiceDisposition,ConditionDifference} from './service-visit-fields';
import {incidentEvidence,isIncident,isStopped,type IncidentEvidence} from './device-incidents';
import {IncidentFields} from './incident-fields';
import React,{useEffect,useId,useRef,useState} from 'react';
import {currentCondition} from './engine';
import {t,translateMessage} from './i18n';
import {actions,serviceOrigin,Condition,Device,labels,State,type CustodyRequest} from './engine';

import CameraScan from './camera-scan';
import {ServiceFields,receiptValues,type ReceiptDraft} from './service-fields';
import type {ServiceReceipt} from './service-receipt';

export const scanMovementActions=['assign','maintenance','warehouse','repair','repairFailed','terminate','inspect','lost','stolen','destroyed'];

type Mode='assign'|'intake';
type Row={serial:string;tid:string;model:string;receipt?:ReceiptDraft;resolution?:'link'|'register';condition?:Condition};
const good:Condition={charger:true,screen:'Good',damage:''};
const key=(value:string)=>value.trim().toLowerCase();

export function addScans(rows:Row[],input:string){
 const next=rows.slice();
 const serials=new Set(rows.map(row=>key(row.serial)));
 for(const raw of input.split(/[\r\n\t]+/)){
  const serial=raw.trim();
  if(!serial||serials.has(key(serial)))continue;
  if(serial.length>150)throw Error('A serial exceeds 150 characters.');
  if(next.length>=200)throw Error('Submit this batch before scanning more than 200 devices.');
  serials.add(key(serial));next.push({serial,tid:'',model:''});
 }
 return next;
}

export function scanIndex(devices:Device[]){
 const bySerial=new Map<string,Device>();
 const byBank=new Map<string,Map<string,Device>>();
 for(const device of devices){
  const serial=key(device.serial),tid=key(device.tid);
  if(!bySerial.has(serial))bySerial.set(serial,device);
  let tids=byBank.get(device.bank);
  if(!tids){tids=new Map();byBank.set(device.bank,tids);}
  if(tid&&!tids.has(tid))tids.set(tid,device);
 }
 return {bySerial,byBank};
}

type ScanIndex=ReturnType<typeof scanIndex>;

export function matchScan(devices:Device[]|ScanIndex,row:Row,bank:string){
 const index=Array.isArray(devices)?scanIndex(devices):devices;
 return index.bySerial.get(key(row.serial))||index.byBank.get(bank)?.get(key(row.tid));
}

type Options={mode:Mode;bank:string;warehouse:string;rep:string;action:string;note:string;dueDate?:string;evidence?:IncidentEvidence;disposition?:string};
export function scannerCommand(state:State,rows:Row[],options:Options,index=scanIndex(state.devices)){
 const {mode,bank,warehouse,rep,action,note}=options;
 const evidence=isIncident(action)?incidentEvidence(action,options.evidence):undefined;
 if(state.roleWorkflow&&action==='maintenance'&&!options.dueDate)throw Error('Enter a valid expected return date');
 if(state.roleWorkflow&&action==='repairFailed'&&!options.disposition)throw Error('Select the final service disposition.');
 const serviceDate=action==='maintenance'&&options.dueDate?{dueDate:options.dueDate}:{};
 if(!rows.length||rows.length>200)throw Error('Scan 1–200 devices.');
 if(!note.trim())throw Error('Enter the receipt or handover reference.');
 const newRows:Row[]=[],ids:string[]=[],replacements:{id:string;tid:string;serial:string}[]=[];
 const conditions:Record<string,Condition>=Object.create(null);
 const receipts:Record<string,ServiceReceipt>=Object.create(null);
 const newConditions:Record<string,Condition>=Object.create(null);
 const tids=new Set<string>();
 for(const row of rows){
  const bySerial=index.bySerial.get(key(row.serial));
  const device=bySerial||index.byBank.get(bank)?.get(key(row.tid));
  if(!bySerial&&device&&state.roleWorkflow)throw Error('Use the owner identity correction for a different serial.');
  if(!bySerial&&row.resolution==='register'&&device)throw Error('This bank already has TID '+row.tid+'. Choose Link existing TID.');
  if(!device){
   if(mode==='assign'&&row.resolution!=='register')throw Error('Enter a matching bank and TID or register serial '+row.serial);
   if(mode==='assign'&&!['assign','maintenance','terminate'].includes(action))throw Error('New terminals can be assigned, sent to maintenance, or returned to the bank.');
   if(action==='assign'&&!rep)throw Error('Select a representative for the batch.');
   if(!row.tid.trim()||!row.model.trim())throw Error('Enter TID and model for '+row.serial);
   if(tids.has(key(row.tid)))throw Error('Duplicate TID in scanned batch: '+row.tid);
   tids.add(key(row.tid));newRows.push(row);newConditions[row.serial]=row.condition||good;
   continue;
  }
  if(ids.includes(device.id))throw Error('Multiple scanned serials resolve to TID '+device.tid);
  if(device.archived||isStopped(device.status)||device.status==='terminated')throw Error('Inactive terminal: '+device.tid);
  if(action==='assign'&&(device.status!=='warehouse'||!rep))throw Error('Select a representative and warehouse-held devices.');
  if(action==='warehouse'&&device.status!=='assigned')throw Error('Warehouse return requires a device held by a representative.');
  if(action==='repair'&&device.status!=='maintenance')throw Error('Service return requires a device in maintenance.');
  if(mode==='intake'&&action==='inspect'&&device.status!=='warehouse')throw Error('Select a movement for the confirmed custody of '+device.tid);
  if(action==='repair'||action==='repairFailed'){
   try{receipts[device.id]=receiptValues(row.receipt);}catch(e){throw Error(row.serial+' · '+t((e as Error).message));}
  }
  ids.push(device.id);conditions[device.id]=currentCondition(row.condition||device.condition);
  if(key(device.serial)!==key(row.serial))replacements.push({id:device.id,tid:device.tid,serial:row.serial});
 }
 const commands:any[]=[];
 if(newRows.length)commands.push({type:'intake',bank,warehouse,note,condition:good,conditions:newConditions,...(mode==='assign'?{action,rep,...serviceDate}:{}),
  rows:newRows.map(({tid,serial,model})=>({tid:tid.trim(),serial,model:model.trim()}))});
 if(ids.length)commands.push({type:'action',ids,action,warehouse,rep,note,...serviceDate,evidence,disposition:options.disposition,condition:good,conditions,replacements,...(Object.keys(receipts).length?{receipts}:{})});
 return commands.length===1?commands[0]:{type:'scanBatch',commands};
}

// Only current serials count as known. An older serial still requires explicit
// TID reconciliation, even if it appears in a terminal's replacement history.
export function scanSummary(devices:Device[]|ScanIndex,rows:Row[]){
 const index=Array.isArray(devices)?scanIndex(devices):devices;
 const unknown=rows.filter(row=>!index.bySerial.has(key(row.serial)));
 return {knownCount:rows.length-unknown.length,unknown};
}

export default function Scanner({mode,state,busy,submit,allocation,allowedActions,initialAction,directMaintenance}:{
 mode:Mode;state:State;busy:boolean;submit:(command:any)=>unknown;allocation?:CustodyRequest;
 allowedActions?:string[];initialAction?:string;directMaintenance?:boolean;
}){
 const draft=allocation?.allocation;
 const [rows,setRows]=useState<Row[]>(()=>draft?.stage==='revision'?allocation.changes.map(change=>({
  serial:change.after.serial,tid:change.after.tid,model:change.after.model,
  resolution:change.before?'link':'register',condition:change.after.condition,
 })):[]);
 const [input,setInput]=useState('');
 const [lastRead,setLastRead]=useState<{serial:string;message:string}|null>(null);
 const [review,setReview]=useState(false);
 const [confirmation,setConfirmation]=useState(false);
 const [error,setError]=useState<{message:string}|null>(null);
 const [bank,setBank]=useState(draft?.bank||allocation?.changes.find(change=>!change.before)?.after.bank||state.banks[0]||''),[warehouse,setWarehouse]=useState(state.warehouses[0]||''),[rep,setRep]=useState(draft?.rep||''),[note,setNote]=useState(draft?.stage==='revision'?draft.commands?.[0]?.note||'':'');
 const [evidence,setEvidence]=useState<IncidentEvidence>({});
 const [disposition,setDisposition]=useState('');
 const [dueDate,setDueDate]=useState('');
 const actionOptions=scanMovementActions.filter(value=>!allowedActions||allowedActions.includes(value));
 const [action,setAction]=useState(draft?'assign':initialAction||(mode==='intake'?'inspect':''));
 const field=useRef<HTMLInputElement>(null),alert=useRef<HTMLDivElement>(null);
 const entryId=useId();
 const index=React.useMemo(()=>scanIndex(state.devices),[state.devices]);
 const {knownCount,unknown}=React.useMemo(()=>scanSummary(index,rows),[index,rows]);
 const hasExisting=knownCount>0||unknown.some(row=>matchScan(index,row,bank));
 const detailRows=mode==='assign'&&!draft&&!['inspect','maintenance','repair','repairFailed'].includes(action)?unknown:rows;
 useEffect(()=>{
  if(!error||!alert.current)return;
  alert.current.focus({preventScroll:true});
  alert.current.scrollIntoView({block:'start'});
 },[error]);
 function capture(text:string,next=false){
  try{
   const batch=addScans(rows,text);
   const serial=text.trim();
   if(!next&&serial){
    const message=batch.length===rows.length?'Already scanned in this batch':
     index.bySerial.has(key(serial))?'Serial found in inventory':'Unknown serial';
    setLastRead({serial,message});
   }else setLastRead(null);
   setRows(batch);setInput('');setReview(next&&batch.length>0);setError(null);
   if(!next)field.current?.focus();
  }catch(e){setLastRead(null);setError({message:(e as Error).message})}
 }
 function update(serial:string,patch:Partial<Row>){setRows(old=>old.map(row=>row.serial===serial?{...row,...patch}:row))}
 async function send(){
  try{
   if(!draft&&!actionOptions.includes(action))throw Error('Select a movement');
   const cmd=scannerCommand(state,rows,{mode,bank,warehouse,rep,action,note,dueDate,evidence,disposition},index);
   if(draft&&rows.length!==draft.count)throw Error('Scan the exact quantity requested');
   const result=await submit(draft?{type:'submitAllocation',requestId:allocation.id,commands:cmd.type==='scanBatch'?cmd.commands:[cmd],reason:note}:cmd);
   if(result!==true){
    const reason=result&&typeof result==='object'&&'error' in result&&typeof result.error==='string'?result.error:'Review the batch and try again.';
    throw Error(reason);
   }
   setRows([]);setInput('');setReview(false);setConfirmation(false);setNote('');setDueDate('');setDisposition('');setEvidence({});setError(null);
  }catch(e){setError({message:e instanceof Error?e.message:'Review the batch and try again.'})}
 }
 return <section className="scanner-section" aria-label={t('Scan devices')}>
 {draft&&<p><strong>{t('Representative')}</strong> {state.reps.find(rep=>rep.id===draft.rep)?.name} · {t('Requested quantity')} {draft.count}</p>}
 {error&&<div className="scanner-alert" ref={alert} role="alert" tabIndex={-1}><strong>{t('Movement could not be submitted')}</strong><div>{translateMessage(error.message)}</div></div>}
 {confirmation?<section className="scan-confirm"><h3>{t('Review movement')}</h3>
 <p>{t(actions[action])} · {rows.length} {t('Devices')} · {note}</p>
 {rep&&action==='assign'&&<p>{t('Representative')} · {t(state.reps.find(person=>person.id===rep)?.name||'')}</p>}
 <ul>{rows.map(row=><li key={row.serial}><bdi>{row.serial}</bdi>{row.receipt&&<> · {t(row.receipt.operating==='working'?'Working':'Still faulty')} · {row.receipt.work} · {row.receipt.cost===''?t('Not recorded'):row.receipt.cost+' '+t('SAR')}</>}</li>)}</ul>
 <button type="button" disabled={busy} onClick={()=>setConfirmation(false)}>{t('Edit details')}</button>
 <button type="button" className="primary" disabled={busy} onClick={send}>{t(directMaintenance&&['maintenance','repair','repairFailed'].includes(action)?'Save record':'Submit for approval')}</button></section>:
 <fieldset disabled={busy}><legend>{t('Scan devices')}</legend>
 {!draft&&(mode==='assign'||hasExisting)&&<label>{t('Action for all scanned devices')}<select value={action} onChange={e=>setAction(e.target.value)}><option value="" disabled>{t('Select…')}</option>{actionOptions.map(a=><option key={a} value={a}>{t(actions[a])}</option>)}</select></label>}
 {!review?<><label htmlFor={entryId}>{t('Serial numbers')}</label>
 <div className="scan-tags">
 {rows.map(row=><button type="button" key={row.serial} aria-label={t('Remove')+' '+row.serial} onClick={()=>{setRows(rows.filter(r=>r.serial!==row.serial));setLastRead(null);}}>{row.serial} ×</button>)}
 <input id={entryId} ref={field} value={input} placeholder={t('Scan or type a serial, then Enter')} onChange={e=>setInput(e.target.value)} onPaste={e=>e.preventDefault()} onKeyDown={e=>{if(e.key==='Enter'||e.key==='Tab'&&input.trim()){e.preventDefault();capture(input)}}}/></div>
 <CameraScan onScan={serial=>capture(serial)}/>
 <p role="status" aria-atomic="true">{rows.length} {t('devices scanned')}{lastRead&&<> · <bdi>{lastRead.serial}</bdi> · {t(lastRead.message)}</>}</p>
 <button type="button" disabled={(!rows.length&&!input.trim())||(!draft&&!action)} onClick={()=>capture(input,true)}>{t('Add scans')}</button></>:
 <><p aria-live="polite"><strong>{t('Known devices')}: {knownCount}</strong> · {t('Unknown serials')}: {unknown.length}</p>
 {(unknown.length>0||mode==='intake')&&<label>{t('Bank for TID lookup / registration')}<select disabled={!!draft?.bank} value={bank} onChange={e=>setBank(e.target.value)}>{state.banks.map(b=><option key={b} value={b}>{t(b)}</option>)}</select></label>}
 {detailRows.map(row=>{
 const d=matchScan(index,row,bank),c=currentCondition(row.condition||d?.condition||good);
 const bySerial=d&&key(d.serial)===key(row.serial);
 return <fieldset key={row.serial} className={bySerial?'':'scanner-unknown'}><legend>{row.serial}{!bySerial&&' · '+t('Unknown serial')}</legend>
 {draft&&<button type="button" onClick={()=>setRows(old=>old.filter(item=>item.serial!==row.serial))}>{t('Remove')} {row.serial}</button>}
 {!bySerial&&<label>{t('Resolve unknown serial')}<select value={row.resolution||'link'} onChange={e=>update(row.serial,{resolution:e.target.value as Row['resolution'],tid:'',model:'',condition:undefined})}><option value="link">{t('Link existing TID')}</option><option value="register">{t('Register new device')}</option></select></label>}
 {!bySerial&&<label>{t('Bank terminal ID')}<input value={row.tid} onChange={e=>update(row.serial,{tid:e.target.value,condition:undefined})}/></label>}
 {d?<><p>{t(d.bank)} · {d.tid} · {d.model} · {t(labels[d.status])} · {state.reps.find(r=>r.id===d.rep)?.name||d.warehouse} · {d.serial}</p>
 <details><summary>{t('Inventory record')}</summary><p>{t('Serial history')}: {d.serials.join(' → ')} · {t('Created')} {d.created} · {t('Updated')} {d.updated} · {t('Charger')} {t(d.condition.charger?'Included':'Missing')} · {t('Screen')} {t(d.condition.screen)} · {t('Damage')} {d.condition.damage||t('None')}</p></details>
 {!bySerial&&<strong>{state.roleWorkflow?t('Use the owner identity correction for a different serial.'):t('Proposed serial replacement')+' '+d.serial+' → '+row.serial}</strong>}</>:
 row.resolution==='register'?<label>{t('New device model')}<input value={row.model} onChange={e=>update(row.serial,{model:e.target.value})}/></label>:<p>{t('Enter the registered TID and select its bank to resolve this serial.')}</p>}
 <label>{t('Screen')}<select value={c.screen} onChange={e=>update(row.serial,{condition:{...c,screen:e.target.value}})}>{['Good','Broken'].map(v=><option key={v} value={v}>{t(v)}</option>)}</select></label>
 <label><input type="checkbox" checked={c.charger} onChange={e=>update(row.serial,{condition:{...c,charger:e.target.checked}})}/> {t('Charger included')}</label>
 {d&&['repair','repairFailed'].includes(action)&&<ConditionDifference sent={d.service?.dispatchCondition??d.condition} current={c}/>}
 {['repair','repairFailed'].includes(action)&&<ServiceFields failed={action==='repairFailed'} value={row.receipt} onChange={receipt=>update(row.serial,{receipt})}/>}
 <label>{t('Damage')}<input value={c.damage} maxLength={1000} onChange={e=>update(row.serial,{condition:{...c,damage:e.target.value}})}/></label>
 </fieldset>})}

 {!draft&&action==='assign'&&<label>{t('Representative')}<select value={rep} onChange={e=>setRep(e.target.value)}>
 <option value="">{t('Select…')}</option>{state.reps.map(person=><option key={person.id} value={person.id}>{t(person.name)}</option>)}</select></label>}
 {(mode==='intake'||action==='warehouse'||action==='repair'&&rows.some(row=>{const device=matchScan(index,row,bank);if(!device)return false;const origin=serviceOrigin(state,device);return !origin.rep&&!origin.warehouse;}))&&<label>{t('Receiving warehouse')}<select value={warehouse} onChange={e=>setWarehouse(e.target.value)}>{state.warehouses.map(w=><option key={w} value={w}>{t(w)}</option>)}</select></label>}
 {action==='maintenance'&&<ServiceDate value={dueDate} change={setDueDate} required={!!state.roleWorkflow}/>}
 {action==='repairFailed'&&state.roleWorkflow&&<ServiceDisposition value={disposition} change={setDisposition}/>} 
 <IncidentFields action={action} value={evidence} change={setEvidence}/>
 {directMaintenance&&['maintenance','repair','repairFailed'].includes(action)&&<p>{t('Operations records this service movement immediately. Custody stays with its current holder.')}</p>}
 <label>{t('Receipt / handover reference')} *<input value={note} maxLength={1500} onChange={e=>setNote(e.target.value)}/></label>
 <button type="button" onClick={()=>{setReview(false);setError(null)}}>{t('Back to scans')}</button><button type="button" disabled={!draft&&!actionOptions.includes(action)} onClick={()=>{
   try{scannerCommand(state,rows,{mode,bank,warehouse,rep,action,note,dueDate,evidence,disposition},index);if(draft&&rows.length!==draft.count)throw Error('Scan the exact quantity requested');setError(null);setConfirmation(true);}
   catch(e){setError({message:(e as Error).message});}
 }}>{t('Review movement')}</button></>}
 </fieldset>}</section>
}
