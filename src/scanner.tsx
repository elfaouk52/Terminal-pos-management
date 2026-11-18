import React,{useRef,useState} from 'react';
import {actions,Condition,Device,labels,State} from './engine';

type Mode='assign'|'intake';
type Row={serial:string;tid:string;model:string;condition?:Condition};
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

export function matchScan(devices:Device[],row:Row,bank:string){
 return devices.find(device=>key(device.serial)===key(row.serial))||
  devices.find(device=>!!key(row.tid)&&device.bank===bank&&key(device.tid)===key(row.tid));
}

type Options={mode:Mode;bank:string;warehouse:string;rep:string;action:string;note:string};
export function scannerCommand(state:State,rows:Row[],options:Options){
 const {mode,bank,warehouse,rep,action,note}=options;
 if(!rows.length||rows.length>200)throw Error('Scan 1–200 devices.');
 if(!note.trim())throw Error('Enter the receipt or handover reference.');
 const newRows:Row[]=[],ids:string[]=[],replacements:{id:string;tid:string;serial:string}[]=[];
 const conditions:Record<string,Condition>=Object.create(null);
 const newConditions:Record<string,Condition>=Object.create(null);
 const tids=new Set<string>();
 for(const row of rows){
  const device=matchScan(state.devices,row,bank);
  if(!device){
   if(mode==='assign')throw Error('Enter a matching bank and TID for serial '+row.serial);
   if(!row.tid.trim()||!row.model.trim())throw Error('Enter TID and model for '+row.serial);
   if(tids.has(key(row.tid)))throw Error('Duplicate TID in scanned batch: '+row.tid);
   tids.add(key(row.tid));newRows.push(row);newConditions[row.serial]=row.condition||good;
   continue;
  }
  if(ids.includes(device.id))throw Error('Multiple scanned serials resolve to TID '+device.tid);
  if(device.archived||device.status==='terminated')throw Error('Inactive terminal: '+device.tid);
  if(action==='assign'&&(device.status!=='warehouse'||!rep))throw Error('Select a representative and warehouse-held devices.');
  if(action==='warehouse'&&device.status!=='assigned')throw Error('Warehouse return requires a device held by a representative.');
  if(action==='repair'&&device.status!=='maintenance')throw Error('Service return requires a device in maintenance.');
  if(mode==='intake'&&action==='inspect'&&device.status!=='warehouse')throw Error('Select a movement for the confirmed custody of '+device.tid);
  ids.push(device.id);conditions[device.id]=row.condition||device.condition;
  if(key(device.serial)!==key(row.serial))replacements.push({id:device.id,tid:device.tid,serial:row.serial});
 }
 const commands:any[]=[];
 if(newRows.length)commands.push({type:'intake',bank,warehouse,note,condition:good,conditions:newConditions,
  rows:newRows.map(({tid,serial,model})=>({tid:tid.trim(),serial,model:model.trim()}))});
 if(ids.length)commands.push({type:'action',ids,action,warehouse,rep,note,condition:good,conditions,replacements});
 return commands.length===1?commands[0]:{type:'scanBatch',commands};
}

export default function Scanner({mode,state,busy,submit}:{mode:Mode;state:State;busy:boolean;submit:(command:any)=>unknown}){
 const [rows,setRows]=useState<Row[]>([]),[input,setInput]=useState(''),[review,setReview]=useState(false),[error,setError]=useState('');
 const [bank,setBank]=useState(state.banks[0]||''),[warehouse,setWarehouse]=useState(state.warehouses[0]||''),[rep,setRep]=useState(''),[note,setNote]=useState('');
 const [action,setAction]=useState(mode==='intake'?'inspect':'assign');
 const field=useRef<HTMLInputElement>(null);
 function capture(text:string,next=false){
  try{const batch=addScans(rows,text);setRows(batch);setInput('');setReview(next&&batch.length>0);setError('');field.current?.focus()}
  catch(e){setError((e as Error).message)}
 }
 function update(serial:string,patch:Partial<Row>){setRows(old=>old.map(row=>row.serial===serial?{...row,...patch}:row))}
 async function send(){
  try{const cmd=scannerCommand(state,rows,{mode,bank,warehouse,rep,action,note});
   if(await submit(cmd)===true){setRows([]);setInput('');setReview(false);setNote('')}setError('');
  }catch(e){setError((e as Error).message)}
 }
 const hasExisting=rows.some(row=>matchScan(state.devices,row,bank));
 return <fieldset disabled={busy}><legend>Barcode scanner</legend>
 {!review?<><label>Scan terminal serials<input ref={field} value={input} placeholder="Scan and press Enter" onChange={e=>setInput(e.target.value)} onPaste={e=>{
 const pasted=e.clipboardData.getData('text');if(/[\r\n\t]/.test(pasted)){e.preventDefault();capture(pasted)}
 }} onKeyDown={e=>{if(e.key==='Enter'||e.key==='Tab'&&input.trim()){e.preventDefault();capture(input)}}}/></label>
 <button type="button" onClick={()=>capture(input)}>Add scan</button>
 <p>{rows.length} serials in batch</p>{rows.map(row=><button type="button" key={row.serial} aria-label={'Remove '+row.serial} onClick={()=>setRows(rows.filter(r=>r.serial!==row.serial))}>{row.serial} ×</button>)}
 <button type="button" disabled={!rows.length&&!input.trim()} onClick={()=>capture(input,true)}>Next · look up inventory</button></>:
 <><label>Bank for TID lookup / intake<select value={bank} onChange={e=>setBank(e.target.value)}>{state.banks.map(b=><option key={b}>{b}</option>)}</select></label>
 {rows.map(row=>{const d=matchScan(state.devices,row,bank);const c=row.condition||d?.condition||good;
 const bySerial=d&&key(d.serial)===key(row.serial);return <fieldset key={row.serial}><legend>{row.serial}</legend>
 {!bySerial&&<label>Bank terminal ID<input value={row.tid} onChange={e=>update(row.serial,{tid:e.target.value})}/></label>}
 {d?<><p>{d.bank} · {d.tid} · {d.model} · {labels[d.status]} · {state.reps.find(r=>r.id===d.rep)?.name||d.warehouse} · {d.serial}</p>
 <details><summary>Inventory record</summary><p>Serial history: {d.serials.join(' → ')} · Created {d.created} · Updated {d.updated} · Charger {d.condition.charger?'included':'missing'} · Screen {d.condition.screen} · Damage {d.condition.damage||'none'}</p></details>
 {!bySerial&&<strong>Proposed serial replacement: {d.serial} → {row.serial}. TID {d.tid} stays assigned to this record.</strong>}</>:
 mode==='intake'?<label>New device model<input value={row.model} onChange={e=>update(row.serial,{model:e.target.value})}/></label>:<p>Enter the registered TID and select its bank to resolve this serial.</p>}
 <label>Screen<select value={c.screen} onChange={e=>update(row.serial,{condition:{...c,screen:e.target.value}})}>{['Good','Cracked','Broken'].map(v=><option key={v}>{v}</option>)}</select></label>
 <label><input type="checkbox" checked={c.charger} onChange={e=>update(row.serial,{condition:{...c,charger:e.target.checked}})}/> Charger included</label>
 <label>Damage<input value={c.damage} maxLength={1000} onChange={e=>update(row.serial,{condition:{...c,damage:e.target.value}})}/></label>
 </fieldset>})}
 {(mode==='assign'||hasExisting)&&<label>Movement for existing devices<select value={action} onChange={e=>setAction(e.target.value)}>{['assign','maintenance','warehouse','repair','terminate','inspect'].map(a=><option key={a} value={a}>{actions[a]}</option>)}</select></label>}
 {hasExisting&&action==='assign'&&<label>Representative<select value={rep} onChange={e=>setRep(e.target.value)}><option value="">Select…</option>{state.reps.map(r=><option key={r.id} value={r.id}>{r.name} · {r.code}</option>)}</select></label>}
 {(mode==='intake'||action==='warehouse'||action==='repair')&&<label>Receiving warehouse<select value={warehouse} onChange={e=>setWarehouse(e.target.value)}>{state.warehouses.map(w=><option key={w}>{w}</option>)}</select></label>}
 <label>Receipt / handover reference<input value={note} maxLength={1500} onChange={e=>setNote(e.target.value)}/></label>
 <button type="button" onClick={()=>setReview(false)}>Back to scans</button><button type="button" onClick={send}>Submit scanned batch for approval</button></>}
 {error&&<p role="alert">{error}</p>}</fieldset>
}
