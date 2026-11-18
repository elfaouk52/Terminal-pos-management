export type Condition={charger:boolean;screen:string;damage:string};
export type Device={id:string;tid:string;serial:string;model:string;bank:string;warehouse:string;rep:string;status:string;condition:Condition;archived:boolean;created:string;updated:string;serials:string[]};
export type Rep={id:string;name:string;region:string;code?:string;phone?:string;city?:string};
export type ManagerRole='DeviceManagers'|'OperationsManagers';
export type Identity={id:string;name:string;role:ManagerRole|null;canEdit?:boolean};
export type Approval={status:'pending'|'approved';requestedBy:string;requestedRole:ManagerRole;approvedBy?:string;approvedName?:string;approvedAt?:string;approvedRole?:ManagerRole};
export type Event={id:string;batch:string;at:string;actor:string;action:string;device:string;tid:string;note:string;before:Device|null;after:Device;approval?:Approval;relatedEvent?:string;requestId?:string;phase?:'requested'|'approved'|'rejected';actorId?:string;actorRole?:ManagerRole;repBefore?:Rep;repAfter?:Rep};
export type Change={before:Device|null;after:Device};
export type CustodyRequest={id:string;at:string;actor:string;actorId:string;role:ManagerRole;status:'pending'|'approved'|'rejected';command:any;changes:Change[];decision?:{actorId:string;actor:string;role:ManagerRole;at:string;reason:string}};
export type State={devices:Device[];events:Event[];reps:Rep[];regions:string[];banks:string[];warehouses:string[];requests?:CustodyRequest[]};
export const emptyState=():State=>({devices:[],events:[],reps:[],regions:['Central','Western','Eastern','Southern','Northern'],banks:['SNB','Al Rajhi'],warehouses:['Main warehouse']});
export const labels:Record<string,string>={warehouse:'In warehouse',assigned:'With representative',maintenance:'Under maintenance',terminated:'Terminated'};
export const actions:Record<string,string>={assign:'Assign from warehouse',warehouse:'Return to warehouse',maintenance:'Send to maintenance',repair:'Receive from maintenance',terminate:'Return to bank',inspect:'Update condition',archive:'Move to trash',restore:'Restore device'};
function must(v:any,msg:string):asserts v {if(!v)throw Error(msg)}
function str(v:any,max=150){must(typeof v==='string','Invalid text field');must(v.length<=max,'Text is too long');return v.trim()}
function condition(v:any):Condition{must(v&&typeof v.charger==='boolean','Record charger status');must(['Good','Cracked','Broken'].includes(v.screen),'Select screen condition');return {charger:v.charger,screen:v.screen,damage:str(v.damage,1000)}}
function execute(source:State,c:any,actor:string):State{
 const s=structuredClone(source),now=new Date().toISOString(),batch=crypto.randomUUID();
 const log=(action:string,before:Device|null,after:Device,note:string)=>s.events.unshift({id:crypto.randomUUID(),batch,at:now,actor,action,device:after.id,tid:after.tid,note,before:before?structuredClone(before):null,after:structuredClone(after)});
 if(c.type==='settings'){
  const name=str(c.name);must(name,'Name is required');
  if(c.kind==='reps'){const existing=c.editId?s.reps.find(r=>r.id===c.editId):undefined;if(c.editId)must(existing,'Representative not found');must(s.regions.includes(c.region),'Select a valid region');must(!s.reps.some(r=>r.id!==existing?.id&&r.name.toLowerCase()===name.toLowerCase()),'Representative already exists');const code=str(c.code||'',50),phone=str(c.phone||'',30),city=str(c.city||'',100);
   must(code&&phone&&city,'Representative code, phone and city are required');
   must(/^[+0-9() -]{7,30}$/.test(phone),'Enter a valid phone number');
   must(!s.reps.some(r=>r.id!==existing?.id&&r.code?.toLowerCase()===code.toLowerCase()),'Representative code already exists');
   const updated:Rep={id:existing?.id||crypto.randomUUID(),name,region:c.region,code,phone,city};if(existing){const before=structuredClone(existing);Object.assign(existing,updated);for(const d of s.devices.filter(d=>d.rep===existing.id)){log('Representative updated',d,d,'Representative profile updated');s.events[0].repBefore=before;s.events[0].repAfter=structuredClone(updated);}}else s.reps.push(updated);}
  else {must(['regions','banks','warehouses'].includes(c.kind),'Invalid category');const list=s[c.kind as 'regions'];must(!list.includes(name),'Name already exists');list.push(name)}
  return s;
 }
 if(c.type==='intake'){
  must(Array.isArray(c.rows)&&c.rows.length>0&&c.rows.length<=200,'Enter 1–200 devices per intake');must(s.devices.length+c.rows.length<=5000,'Workspace limit: 5,000 device records');
  must(s.banks.includes(c.bank)&&s.warehouses.includes(c.warehouse),'Select bank and warehouse');const cond=condition(c.condition),note=str(c.note||'',1500);
  for(const [index,row] of c.rows.entries()){for(const key of ['tid','serial','model'])must(typeof row?.[key]==='string'&&row[key].trim(),`Row ${index+1}: ${key.toUpperCase()} is required.`);const tid=str(row.tid),serial=str(row.serial),model=str(row.model);must(tid&&serial&&model,'TID, serial and model are required');must(!s.devices.some(d=>d.bank===c.bank&&d.tid.toLowerCase()===tid.toLowerCase()),'TID already exists for this bank: '+tid);must(!s.devices.some(d=>d.serial.toLowerCase()===serial.toLowerCase()),'Serial already exists: '+serial);
   const d:Device={id:crypto.randomUUID(),tid,serial,model,bank:c.bank,warehouse:c.warehouse,rep:'',status:'warehouse',condition:cond,archived:false,created:now,updated:now,serials:[serial]};s.devices.push(d);log('Bank intake',null,d,note);
  }return s;
 }
 must(c.type==='action'&&Object.keys(actions).includes(c.action),'Invalid operation');must(Array.isArray(c.ids)&&c.ids.length>0&&c.ids.length<=200&&new Set(c.ids).size===c.ids.length,'Select 1–200 unique devices');
 const note=str(c.note||'',1500);must(note,'A movement reference or note is required');const cond=condition(c.condition);
 for(const id of c.ids){const d=s.devices.find(d=>d.id===id);must(d,'Device not found');const before=structuredClone(d);
  must(c.action==='restore'?d.archived:!d.archived,'Device is in trash or already restored');
  if(!['archive','restore'].includes(c.action))must(d.status!=='terminated','Terminated devices cannot be moved');
  if(c.action==='assign'){must(d.status==='warehouse','Return the device to the warehouse before assigning it to a representative');must(s.reps.some(r=>r.id===c.rep),'Select representative');must(c.rep!==d.rep,'Device is already with this representative');d.rep=c.rep;d.warehouse='';d.status='assigned';}
  if(c.action==='warehouse'){must(d.status==='assigned','Only assigned devices can be returned; use Receive from maintenance for repairs');must(s.warehouses.includes(c.warehouse),'Select warehouse');d.status='warehouse';d.rep='';d.warehouse=c.warehouse;}
  if(c.action==='maintenance'){must(['warehouse','assigned'].includes(d.status),'Device is already under maintenance');d.status='maintenance';d.rep='';d.warehouse='';}
  if(c.action==='repair'){must(d.status==='maintenance','Device must be under maintenance');must(c.ids.length===1,'Receive repaired devices individually');must(s.warehouses.includes(c.warehouse),'Select warehouse');const serial=str(c.serial||d.serial);must(serial,'Serial is required');must(!s.devices.some(x=>x.id!==d.id&&x.serial.toLowerCase()===serial.toLowerCase()),'Replacement serial already exists');if(serial!==d.serial){d.serial=serial;d.serials.push(serial)}d.status='warehouse';d.warehouse=c.warehouse;d.rep='';}
  if(c.action==='terminate'){d.status='terminated';d.rep='';d.warehouse='';}
  if(c.action==='archive')d.archived=true;
  if(c.action==='restore')d.archived=false;
  if(!['archive','restore'].includes(c.action))d.condition=cond;
  d.updated=now;log(actions[c.action],before,d,note);
 }
 return s;
}


const isManager=(identity:Identity|undefined):identity is Identity&{role:ManagerRole}=>!!identity&&typeof identity.id==='string'&&!!identity.id.trim()&&typeof identity.name==='string'&&!!identity.name.trim()&&['DeviceManagers','OperationsManagers'].includes(identity.role||'');
const equal=(a:any,b:any)=>JSON.stringify(a)===JSON.stringify(b);
const lower=(value:string)=>value.toLowerCase();

// Keep only validated business fields. Never persist actor, role or proposed state
// received from a client as authority for approval.
function commandData(c:any){
 if(c.type==='intake')return {type:c.type,rows:c.rows?.map((r:any)=>({tid:r?.tid,serial:r?.serial,model:r?.model})),bank:c.bank,warehouse:c.warehouse,condition:c.condition,note:c.note||''};
 return {type:c.type,action:c.action,ids:c.ids,rep:c.rep,warehouse:c.warehouse,serial:c.serial,condition:c.condition,note:c.note||''};
}
function audit(s:State,r:CustodyRequest,phase:'requested'|'approved'|'rejected',identity:Identity&{role:ManagerRole},reason:string){
 const at=new Date().toISOString();
 for(const change of r.changes){
  s.events.unshift({id:crypto.randomUUID(),batch:r.id,requestId:r.id,at,actor:identity.name,actorId:identity.id,actorRole:identity.role,
   action:`${phase}: ${r.command.type==='intake'?'Bank intake':actions[r.command.action]}`,phase,device:change.after.id,tid:change.after.tid,
   note:reason,before:structuredClone(change.before),after:structuredClone(phase==='approved'?s.devices.find(d=>d.id===change.after.id)!:change.after)});
 }
}

export function applyCommand(source:State,c:any,_actor:string,identity?:Identity):State{
 must(c&&typeof c==='object','Invalid operation');
 const canEdit=identity?.canEdit===true;
 const manager=isManager(identity);
 if(c.type==='settings'){
  must(manager||canEdit,'Editing requires an authorized account');
  const next=execute(source,c,identity!.name);for(const event of next.events.slice(0,next.events.length-source.events.length)){event.actorId=identity!.id;if(manager)event.actorRole=identity.role;}return next;
 }
 must(manager,'A device manager or operations manager must perform this operation');
 const s=structuredClone(source);s.requests??=[];
 if(c.type==='approve'||c.type==='reject'){
  // eventId is accepted for older clients only for a NEW request event.
  const requestId=c.requestId||s.events.find(e=>e.id===c.eventId)?.requestId;
  const r=s.requests.find(r=>r.id===requestId);must(r,'Request not found; legacy acknowledgements require manual review');
  must(r.status==='pending','Request has already been decided');
  must(r.actorId!==identity.id,'You cannot decide your own request');
  must(r.role!==identity.role,'Decision must come from the other manager role');
  const reason=str(c.reason||'',1500);if(c.type==='reject')must(reason,'A rejection reason is required');
  if(c.type==='approve'){
   // Reject stale snapshots even when another process changed this document.
   for(const ch of r.changes){const current=s.devices.find(d=>d.id===ch.after.id);
    must(ch.before?equal(current,ch.before):!current,'Device state changed; reject this stale request and submit again');}
   // Revalidate serial/TID uniqueness, references, transitions and capacity now.
   execute(s,r.command,identity.name);
   for(const ch of r.changes){const d=structuredClone(ch.after);d.updated=new Date().toISOString();
    const index=s.devices.findIndex(x=>x.id===d.id);if(index<0)s.devices.push(d);else s.devices[index]=d;
   }
  }
  r.status=c.type==='approve'?'approved':'rejected';
  r.decision={actorId:identity.id,actor:identity.name,role:identity.role,at:new Date().toISOString(),reason};
  audit(s,r,r.status,identity,reason||'Approved');
  return s;
 }
 must(c.type==='intake'||c.type==='action','Invalid operation');
 const command=commandData(c);
 const proposed=execute(s,command,identity.name); // validation only, never persisted as confirmed state
 const newEvents=proposed.events.slice(0,proposed.events.length-s.events.length);
 const changes:Change[]=newEvents.map(e=>({before:e.before,after:e.after}));
 const pending=s.requests.filter(r=>r.status==='pending');
 for(const ch of changes){
  must(!pending.some(r=>r.changes.some(x=>x.after.id===ch.after.id)),'Device already has a pending request');
  must(!pending.some(r=>r.changes.some(x=>lower(x.after.serial)===lower(ch.after.serial))),'Serial is reserved by a pending request');
  must(!pending.some(r=>r.changes.some(x=>x.after.bank===ch.after.bank&&lower(x.after.tid)===lower(ch.after.tid))),'TID is reserved by a pending request');
 }
 const request:CustodyRequest={id:crypto.randomUUID(),at:new Date().toISOString(),actor:identity.name,actorId:identity.id,role:identity.role,status:'pending',command:structuredClone(command),changes};
 s.requests.unshift(request);audit(s,request,'requested',identity,str(command.note||'',1500));
 return s;
}
