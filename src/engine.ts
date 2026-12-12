import {incidentEvidence,incidentTitles,isIncident,isStopped,type IncidentEvidence} from './device-incidents';
import {isFinance, isBankReceipt, isBankRequest, isBankReturn, matchAllocationScans, mayDecideMovement,
 directServiceMovement, mayCheckAllocation, mayPrepareAllocation, mayReviewAllocation, movementAllowed, movementReviewers, mayWithdraw, serialKey, visibleNotices,
 type NoticeKind, type WorkflowNotice} from './workflow-rules';
import {validateRepresentative} from './representative-import-data';
import {validateReceipt,type ServiceReceipt} from './service-receipt';
export type Condition={charger:boolean;screen:string;damage:string};
export function currentCondition(value:Condition):Condition{
 return value.screen==='Cracked'?{...value,screen:'Broken'}:value;
}
export type ServiceRecord={dispatchCondition?:Condition;status:'open'|'unrepaired'|'repaired';sentAt?:string;dueDate?:string;resolvedAt?:string;receipt?:ServiceReceipt;note?:string};
export type Device={incident?:IncidentEvidence;service?:ServiceRecord;id:string;tid:string;serial:string;model:string;bank:string;warehouse:string;rep:string;status:string;condition:Condition;archived:boolean;created:string;updated:string;serials:string[]};
import {destination,updateOrganization,validateLink,type Supervisor,type OrgEvent} from './organization';
export type Rep={active?:boolean;supervisorId?:string;id:string;name:string;region:string;code?:string;phone?:string;city?:string};
export type ManagerRole='DeviceManagers'|'OperationsManagers'|'FinanceManagers'|'FinanceLead'|'FinanceOfficer'|'Owner';
import {canOpenPage,permitted,commandPermission,type Permission,type WorkspacePage} from './account-permissions';
export type Identity={staffRole?:string;allowedPages?:WorkspacePage[];permissions?:Permission[];id:string;name:string;code?:string;role:ManagerRole|null;canEdit?:boolean};
export type Approval={status:'pending'|'approved';requestedBy:string;requestedRole:ManagerRole;approvedBy?:string;approvedName?:string;approvedAt?:string;approvedRole?:ManagerRole};
export type Event={id:string;batch:string;at:string;actor:string;action:string;device:string;tid:string;note:string;before:Device|null;after:Device;approval?:Approval;relatedEvent?:string;requestId?:string;phase?:'requested'|'approved'|'rejected'|'withdrawn';actorId?:string;actorCode?:string;actorRole?:ManagerRole;staffRole?:string;repBefore?:Rep;repAfter?:Rep};
export type DecisionStatus='pending'|'approved'|'rejected'|'withdrawn';
export type Decision={staffRole?:string;actorId:string;actorCode?:string;actor:string;role:ManagerRole;at:string;reason:string};
export type Change={before:Device|null;after:Device;status?:DecisionStatus;decision?:Decision};
export type AllocationStage='requested'|'preparing'|'financeCheck'|'operations'|'revision'|'completed'|'rejected'|'withdrawn';
export type Allocation={destination?:ReturnType<typeof destination>;rep:string;bank?:string;reviewRole?:ManagerRole;count:number;stage:AllocationStage;preparedBy?:string;
 commands?:any[];history:(Decision&{stage:AllocationStage})[]};
export type CustodyRequest={staffRole?:string;id:string;code?:string;flow?:'bank'|'movement';allocation?:Allocation;at:string;actor:string;actorId:string;actorCode?:string;role:ManagerRole;status:DecisionStatus|'mixed';command:any;changes:Change[];decision?:Decision};
export type State={supervisors?:Supervisor[];orgHistory?:OrgEvent[];models?:string[];devices:Device[];events:Event[];reps:Rep[];regions:string[];banks:string[];warehouses:string[];requests?:CustodyRequest[];roleWorkflow?:boolean;requestSequence?:number;notices?:WorkflowNotice[]};
export function deviceModels(state:State){
 return [...new Set([...(state.models||[]),...state.devices.map(device=>device.model),'Newland N950','Newland N910'])].filter(Boolean).sort();
}
export const emptyState=():State=>({devices:[],events:[],reps:[],regions:['Central','Western','Eastern','Southern','Northern'],banks:['SNB','Al Rajhi'],warehouses:['Main warehouse']});
export const labels:Record<string,string>={...incidentTitles,serviceDamaged:'Damaged after service',outOfService:'Out of service',warehouse:'In warehouse',assigned:'With representative',maintenance:'Under maintenance',terminated:'Terminated'};
export const actions:Record<string,string>={...incidentTitles,reopen:'Reopen stopped device',assign:'Assign from warehouse',warehouse:'Return to warehouse',maintenance:'Send to maintenance',repair:'Receive from maintenance',repairFailed:'Record unsuccessful repair',terminate:'Return to bank',inspect:'Update condition',archive:'Move to trash',restore:'Restore device'};
function must(v:any,msg:string):asserts v {if(!v)throw Error(msg)}
function str(v:any,max=150){must(typeof v==='string','Invalid text field');must(v.length<=max,'Text is too long');return v.trim()}
function condition(v:any):Condition{must(v&&typeof v.charger==='boolean','Record charger status');must(['Good','Broken'].includes(v.screen),'Select screen condition');return {charger:v.charger,screen:v.screen,damage:str(v.damage,1000)}}
function deviceCondition(map:any,key:string) {
 return map&&Object.hasOwn(map,key)?condition(map[key]):undefined;
}
export function isMaintenanceOverdue(device:Device,today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())){
 return device.status==='maintenance'&&!!device.service?.dueDate&&device.service.dueDate<today;
}
function validDay(value:unknown):value is string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
}
function beginService(now:string,dueDate:unknown,note:string):ServiceRecord{
 if(!dueDate)return {status:'open',sentAt:now,note};
 must(validDay(dueDate),'Enter a valid expected return date');
 return {status:'open',sentAt:now,dueDate,note};
}
export function serviceOrigin(state:State,device:Device):Pick<Device,'rep'|'warehouse'> {
 if(!state.roleWorkflow||device.rep||device.warehouse)return {rep:device.rep,warehouse:device.warehouse};
 const dispatch=state.events.find(event=>event.device===device.id&&event.after.status==='maintenance'&&
  event.before&&event.before.status!=='maintenance'&&confirmedMovement(event));
 return {rep:dispatch?.before?.rep||'',warehouse:dispatch?.before?.warehouse||''};
}

function execute(source:State,c:any,actor:string):State{
 const s=structuredClone(source),now=new Date().toISOString(),batch=crypto.randomUUID();
 const log=(action:string,before:Device|null,after:Device,note:string)=>s.events.unshift({id:crypto.randomUUID(),batch,at:now,actor,action,device:after.id,tid:after.tid,note,before:before?structuredClone(before):null,after:structuredClone(after)});
 if(c.type==='settings'){
  if(['supervisors','staffActivity'].includes(c.kind)){updateOrganization(s,c);return s;}
  if(c.kind==='repImport'){
   must(Array.isArray(c.rows)&&c.rows.length>=1&&c.rows.length<=200,'Import 1–200 representatives per batch');
   for(const [index,row] of c.rows.entries()){
    try{
     const values=validateRepresentative(row,s.reps,s.regions);
     s.reps.push({id:crypto.randomUUID(),...values});
    }catch(error){throw Error('Row '+(index+1)+': '+error.message)}
   }
   return s;
  }
  const name=str(c.name);must(name,'Name is required');
  if(c.kind==='reps'){const existing=c.editId?s.reps.find(r=>r.id===c.editId):undefined;if(c.editId)must(existing,'Representative not found');must(s.regions.includes(c.region),'Select a valid region');must(!s.reps.some(r=>r.id!==existing?.id&&r.name.toLowerCase()===name.toLowerCase()),'Representative already exists');const code=str(c.code||'',50),phone=str(c.phone||'',30),city=str(c.city||'',100);
   must(code&&phone&&city,'Representative code, phone and city are required');
   must(/^[+0-9() -]{7,30}$/.test(phone),'Enter a valid phone number');
   must(!s.reps.some(r=>r.id!==existing?.id&&r.code?.toLowerCase()===code.toLowerCase()),'Representative code already exists');
   const updated:Rep={...existing,supervisorId:c.supervisorId??existing?.supervisorId??'',id:existing?.id||crypto.randomUUID(),name,region:c.region,code,phone,city};validateLink(s,updated,existing);if(existing){const before=structuredClone(existing);Object.assign(existing,updated);for(const d of s.devices.filter(d=>d.rep===existing.id)){log('Representative updated',d,d,'Representative profile updated');s.events[0].repBefore=before;s.events[0].repAfter=structuredClone(updated);}}else s.reps.push(updated);}
  else {if(c.kind==='models')s.models=deviceModels(s);must(['regions','banks','warehouses','models'].includes(c.kind),'Invalid category');const list=s[c.kind as 'regions'];must(!list.includes(name),'Name already exists');list.push(name)}
  return s;
 }
 if(c.type==='intake'){
  must(Array.isArray(c.rows)&&c.rows.length>0&&c.rows.length<=200,'Enter 1–200 devices per intake');must(s.devices.length+c.rows.length<=5000,'Workspace limit: 5,000 device records');
  must(s.banks.includes(c.bank)&&s.warehouses.includes(c.warehouse),'Select bank and warehouse');const cond=condition(c.condition),note=str(c.note||'',1500);
  for(const [index,row] of c.rows.entries()){for(const key of ['tid','serial','model'])must(typeof row?.[key]==='string'&&row[key].trim(),`Row ${index+1}: ${key.toUpperCase()} is required.`);const tid=str(row.tid),serial=str(row.serial),model=str(row.model);must(tid&&serial&&model,'TID, serial and model are required');must(!s.devices.some(d=>(!s.roleWorkflow||d.bank===c.bank)&&d.tid.trim().toLowerCase()===tid.toLowerCase()),'TID already exists: '+tid);must(!s.devices.some(d=>d.serial.toLowerCase()===serial.toLowerCase()),'Serial already exists: '+serial);
   const d:Device={id:crypto.randomUUID(),tid,serial,model,bank:c.bank,warehouse:c.warehouse,rep:'',status:'warehouse',condition:deviceCondition(c.conditions,serial)??cond,archived:false,created:now,updated:now,serials:[serial]};if(c.action){
    must(['assign','maintenance','terminate'].includes(c.action),'Invalid movement for new intake');
    must(note,'A movement reference or note is required');
    if(c.action==='assign'){destination(s,c.rep);d.status='assigned';d.rep=c.rep;}
    if(c.action==='maintenance'){d.status='maintenance';d.service={...beginService(now,c.dueDate,note),dispatchCondition:structuredClone(d.condition)};}
    if(c.action==='terminate')d.status='terminated';
    d.warehouse='';
   }
   s.devices.push(d);log(c.action?'Bank intake + '+actions[c.action]:'Bank intake',null,d,note);
  }return s;
 }
 must(c.type==='action'&&Object.keys(actions).includes(c.action),'Invalid operation');must(Array.isArray(c.ids)&&c.ids.length>0&&c.ids.length<=200&&new Set(c.ids).size===c.ids.length,'Select 1–200 unique devices');
 const note=str(c.note||'',1500);must(note,'A movement reference or note is required');const cond=condition(c.condition);
 const replacements=c.replacements??[];
 must(Array.isArray(replacements)&&replacements.length<=c.ids.length,'Invalid serial replacements');
 must(new Set(replacements.map(r=>r?.id)).size===replacements.length,'Duplicate replacement device');
 for(const replacement of replacements)must(replacement&&c.ids.includes(replacement.id),'Replacement device not selected');
 for(const id of c.ids){const d=s.devices.find(d=>d.id===id);must(d,'Device not found');const before=structuredClone(d);
  must(c.action==='restore'?d.archived:!d.archived,'Device is in trash or already restored');
  if(isStopped(d.status))must(c.action==='reopen','This device is stopped.');
  if(c.action==='reopen'){
   must(isStopped(d.status)&&s.warehouses.includes(c.warehouse),'Select a stopped device and destination warehouse.');
   d.status='warehouse';d.warehouse=c.warehouse;d.rep='';delete d.incident;
  }
  if(isIncident(c.action)){
   must(['warehouse','assigned','maintenance'].includes(d.status),'This device is stopped.');
   d.incident=incidentEvidence(c.action,c.evidence);d.status=c.action;d.rep='';d.warehouse='';
   if(before.status==='maintenance'&&d.service)d.service.resolvedAt=now;
  }
  if(!['archive','restore'].includes(c.action))must(d.status!=='terminated','Terminated devices cannot be moved');
  if(c.action==='assign'){must(d.status==='warehouse','Return the device to the warehouse before assigning it to a representative');destination(s,c.rep);must(c.rep!==d.rep,'Device is already with this representative');d.rep=c.rep;d.warehouse='';d.status='assigned';}
  if(c.action==='warehouse'){must(d.status==='assigned','Only assigned devices can be returned; use Receive from maintenance for repairs');must(s.warehouses.includes(c.warehouse),'Select warehouse');d.status='warehouse';d.rep='';d.warehouse=c.warehouse;}
  if(c.action==='maintenance'){must(['warehouse','assigned'].includes(d.status),'Device is already under maintenance');d.status='maintenance';if(!s.roleWorkflow){d.rep='';d.warehouse='';}d.service={...beginService(now,c.dueDate,note),dispatchCondition:structuredClone(deviceCondition(c.conditions,id)??cond)};}
  if(c.action==='repairFailed'){
   must(d.status==='maintenance','Device must be under maintenance');
   d.service={...d.service,status:'unrepaired',note};
   if(c.disposition){
    must(['serviceDamaged','outOfService'].includes(c.disposition),'Select the final service disposition.');
    d.status=c.disposition;d.service.resolvedAt=now;d.rep='';d.warehouse='';
   }
  }
  if(c.action==='repair'){
   must(d.status==='maintenance','Device must be under maintenance');
   const origin=serviceOrigin(s,d);
   const rep=s.roleWorkflow?origin.rep:'';
   const warehouse=rep?'':(s.roleWorkflow&&origin.warehouse||c.warehouse);
   must(rep||s.warehouses.includes(warehouse),'Select warehouse');
   d.status=rep?'assigned':'warehouse';d.warehouse=warehouse;d.rep=rep;d.service={...d.service,status:'repaired',resolvedAt:now,note};
  }
  if(c.receipts && ['repair','repairFailed'].includes(c.action)){
   must(Object.hasOwn(c.receipts,id),'Enter the repair result for each device.');
   d.service!.receipt=validateReceipt(c.receipts[id]);
   if(c.action==='repairFailed')must(d.service!.receipt.operating==='faulty','An unsuccessful repair must be recorded as still faulty.');
  }
  if(c.dueDate && !c.disposition && (c.action==='inspect'||c.action==='repairFailed')){
   must(d.status==='maintenance','Follow-up dates are available for maintenance devices only');
   const date=beginService(now,c.dueDate,note).dueDate;
   d.service={status:'open',...d.service,dueDate:date,note};
  }
  const replacement=replacements.find(r=>r.id===id);
  if(replacement)must(typeof replacement.tid==='string'&&lower(replacement.tid.trim())===lower(d.tid),'Replacement TID does not match inventory');
  const newSerial=replacement?.serial??(c.action==='repair'&&c.ids.length===1?c.serial:undefined);
  if(replacement||newSerial){
   const serial=str(newSerial);must(serial,'Replacement serial required');
   must(!['archive','restore'].includes(c.action),'Cannot change serial on archive or restore');
   must(!s.devices.some(x=>x.id!==id&&lower(x.serial)===lower(serial)),'Replacement serial already exists');
   must(!s.roleWorkflow||serial===d.serial,'Use the owner identity correction for a different serial.');
   if(serial!==d.serial){d.serial=serial;d.serials.push(serial);}
  }
  if(c.action==='terminate'){d.status='terminated';d.rep='';d.warehouse='';}
  if(c.action==='archive'){
   must(!s.roleWorkflow||d.status!=='terminated','Bank returns stay in the movement register.');
   d.archived=true;
  }
  if(c.action==='restore')d.archived=false;
  if(!isIncident(c.action)&&!['archive','restore','reopen'].includes(c.action)&&!(s.roleWorkflow&&['assign','warehouse','terminate'].includes(c.action))){
   d.condition=deviceCondition(c.conditions,id)??(s.roleWorkflow&&c.action==='terminate'?d.condition:cond);
  }
  d.updated=now;log(actions[c.action],before,d,note);
 }
 return s;
}


const isManager=(identity:Identity|undefined):identity is Identity&{role:ManagerRole}=>!!identity&&typeof identity.id==='string'&&!!identity.id.trim()&&typeof identity.name==='string'&&!!identity.name.trim()&&['DeviceManagers','OperationsManagers','FinanceManagers','FinanceLead','FinanceOfficer','Owner'].includes(identity.role||'');
const equal=(a:any,b:any)=>JSON.stringify(a)===JSON.stringify(b);
const lower=(value:string)=>value.toLowerCase();

// Keep only validated business fields. Never persist actor, role or proposed state
// received from a client as authority for approval.
function commandData(c:any){
 if(c.type==='intake')return {type:c.type,bankReference:c.bankReference?str(c.bankReference):undefined,receivedOn:c.receivedOn,action:c.action,rep:c.rep,dueDate:c.dueDate,rows:c.rows?.map((r:any)=>({tid:r?.tid,serial:r?.serial,model:r?.model})),bank:c.bank,warehouse:c.warehouse,condition:c.condition,conditions:c.conditions,note:c.note||''};
 return {type:c.type,action:c.action,dueDate:c.dueDate,ids:c.ids,...(c.action==='repairFailed'?{disposition:c.disposition}:{}),...(isIncident(c.action)?{evidence:incidentEvidence(c.action,c.evidence)}:{}),...(c.receipts&&['repair','repairFailed'].includes(c.action)?{receipts:Object.fromEntries(Object.entries(c.receipts).map(([id,value])=>[id,validateReceipt(value)]))}:{}),replacements:c.replacements,rep:c.rep,warehouse:c.warehouse,serial:c.serial,condition:c.condition,conditions:c.conditions,note:c.note||''};
}
function audit(s:State,r:CustodyRequest,phase:'requested'|'approved'|'rejected'|'withdrawn',identity:Identity&{role:ManagerRole},reason:string){
 const at=new Date().toISOString();
 for(const change of r.changes){
  s.events.unshift({id:crypto.randomUUID(),batch:r.id,requestId:r.id,at,actor:identity.name,actorId:identity.id,actorCode:identity.code||identity.id,actorRole:identity.role,staffRole:identity.staffRole,
   action:`${phase}: ${r.command.type==='intake'?(r.command.action?'Bank intake + '+actions[r.command.action]:'Bank intake'):actions[r.command.action]}`,phase,device:change.after.id,tid:change.after.tid,
   note:reason,before:structuredClone(change.before),after:structuredClone(phase==='approved'?s.devices.find(d=>d.id===change.after.id)!:change.after)});
 }
}

type Manager = Identity & {role:ManagerRole};

function identifyRequest(s:State, identity:Manager) {
 const number=(s.requestSequence||0)+1;
 s.requestSequence=number;
 return {id:crypto.randomUUID(),code:'REQ'+number,at:new Date().toISOString(),
  actor:identity.name,actorId:identity.id,actorCode:identity.code||identity.id,staffRole:identity.staffRole,role:identity.role,status:'pending' as const};
}

function notice(s:State, request:CustodyRequest, kind:NoticeKind, roles:ManagerRole[],details:{reason?:string;deviceCount?:number}={}) {
 (s.notices??=[]).unshift({id:crypto.randomUUID(),requestId:request.id,kind,roles,...details,at:new Date().toISOString()});
}

function decisionBy(identity:Manager, reason:string):Decision {
 return {staffRole:identity.staffRole,actorId:identity.id,actorCode:identity.code||identity.id,actor:identity.name,role:identity.role,at:new Date().toISOString(),reason};
}

function reserveChanges(s:State, changes:Change[], except?:string) {
 const reserved=(s.requests||[]).filter(r=>r.id!==except&&r.status==='pending')
  .flatMap(r=>r.changes.filter(c=>(c.status??r.status)==='pending'));
 for(const ch of changes){
  must(!reserved.some(x=>x.after.id===ch.after.id),'Device already has a pending request');
  must(!reserved.some(x=>serialKey(x.after.serial)===serialKey(ch.after.serial)),'Serial is reserved by a pending request');
  must(!reserved.some(x=>(!s.roleWorkflow||x.after.bank===ch.after.bank)&&serialKey(x.after.tid)===serialKey(ch.after.tid)),'TID is reserved by a pending request');
 }
}

function propose(s:State, commands:any[], identity:Manager) {
 const proposed=commands.reduce((state,c)=>execute(state,c,identity.name),s);
 return proposed.events.slice(0,proposed.events.length-s.events.length).map(e=>({before:e.before,after:e.after}));
}

function selectedCommand(command:any, selected:Change[]) {
 if(command.type==='intake'){
  const tids=new Set(selected.filter(ch=>!ch.before).map(ch=>lower(ch.after.tid)));
  return {...command,rows:command.rows.filter(row=>tids.has(lower(row.tid.trim())))};
 }
 const ids=command.ids.filter(id=>selected.some(ch=>ch.after.id===id));
 return {...command,ids,serial:command.ids.length===1?command.serial:undefined,
  replacements:command.replacements?.filter(change=>ids.includes(change.id))};
}

function applySelected(s:State, r:CustodyRequest, commands:any[], selected:Change[], identity:Manager, at:string) {
 for(const ch of selected){
  const current=s.devices.find(d=>d.id===ch.after.id);
  must(ch.before?equal(current,ch.before):!current,'Device state changed; reject this stale request and submit again');
 }
 // Revalidate the exact selected devices against the latest inventory as one batch.
 const subset=commands.map(command=>selectedCommand(command,selected)).filter(c=>c.type==='intake'?c.rows.length:c.ids.length);
 const validated=propose(s,subset.map(command=>({...command,condition:currentCondition(command.condition),
  conditions:command.conditions&&Object.fromEntries(Object.entries(command.conditions).map(([id,value])=>[id,currentCondition(value as Condition)]))})),identity);
 for(const ch of selected){
  const replay=validated.find(value=>ch.before?value.before?.id===ch.before.id:!value.before&&lower(value.after.tid)===lower(ch.after.tid));
  must(replay,'Device state changed; reject this stale request and submit again');
  const d=replay.after;
  if(!ch.before)d.id=ch.after.id;
  d.condition=currentCondition(d.condition);
  d.updated=at;
  if(!ch.before)d.created=at;
  if(d.service && r.command.action==='maintenance')d.service.sentAt=at;
  if(d.service && r.command.action==='repair')d.service.resolvedAt=at;
  ch.after=structuredClone(d);
  const index=s.devices.findIndex(x=>x.id===d.id);
  if(index<0)s.devices.push(d);else s.devices[index]=d;
 }
}

function decideMovement(s:State,c:any,identity:Manager) {
 const requestId=c.requestId||s.events.find(e=>e.id===c.eventId)?.requestId;
 const r=s.requests!.find(r=>r.id===requestId);
 must(r,'Request not found; legacy acknowledgements require manual review');
 must(r.status==='pending','Request has already been decided');
 must(r.actorId!==identity.id,'You cannot decide your own request');
 must(mayDecideMovement(r,identity,s),s.roleWorkflow?'Decision requires the designated approver':'Decision requires a finance or operations manager');
 const pending=r.changes.filter(ch=>(ch.status??r.status)==='pending');
 const ids=c.deviceIds??pending.map(ch=>ch.after.id);
 must(Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length,'Select unique pending devices');
 const selected=pending.filter(ch=>ids.includes(ch.after.id));
 must(selected.length===ids.length,'Selected device has already been decided or is outside this request');
 if(r.flow==='bank')must(selected.length===pending.length,'Decide the complete bank batch');
 const reason=str(c.reason||'',1500);
 if(c.type==='reject')must(reason,'A rejection reason is required');
 const decision=decisionBy(identity,reason);
 const status=c.type==='approve'?'approved':'rejected';
 if(status==='approved')applySelected(s,r,[r.command],selected,identity,decision.at);
 for(const ch of selected){ch.status=status;ch.decision=decision;}
 const statuses=new Set(r.changes.map(ch=>ch.status??'pending'));
 r.status=statuses.has('pending')?'pending':statuses.size===1?status:'mixed';
 if(selected.length===r.changes.length)r.decision=decision;
 audit(s,{...r,changes:selected},status,identity,reason||(status==='approved'?'Approved':'Rejected'));
 if((r.flow==='bank'||s.roleWorkflow&&isBankRequest(r))&&status==='approved')notice(s,r,isBankReceipt(r)?'bankReceived':'bankReturned',['OperationsManagers']);
 else if(s.roleWorkflow&&r.command.action==='archive')
  notice(s,r,status==='approved'?'movementApproved':'movementRejected',[r.role],{reason,deviceCount:selected.length});
 else if(s.roleWorkflow&&!isBankRequest(r)&&(r.role==='OperationsManagers'||status==='approved'))
  notice(s,r,status==='approved'?'movementApproved':'movementRejected',['OperationsManagers'],{reason,deviceCount:selected.length});
 return s;
}

function allocationCommand(s:State,c:any,identity:Manager) {
 must(s.roleWorkflow,'Activate the new roles first');
 if(c.type==='requestAllocation'){
  must(identity.role==='OperationsManagers','Only Operations can request an allocation');
  must(s.banks.includes(c.bank),'Select bank');
  const target=destination(s,c.rep);
  must(Number.isInteger(c.count)&&c.count>=1&&c.count<=200,'Enter a quantity from 1 to 200');
  const note=str(c.note||'',1500);
  const request:CustodyRequest={...identifyRequest(s,identity),command:{type:'allocation',action:'assign',note},changes:[],
   allocation:{destination:target,rep:c.rep,bank:c.bank,count:c.count,stage:'requested',history:[{...decisionBy(identity,note),stage:'requested'}]}};
  s.requests!.unshift(request);
  notice(s,request,'allocationReview',['FinanceOfficer','FinanceLead']);
  return s;
 }
 const r=s.requests!.find(item=>item.id===c.requestId);
 must(r?.allocation&&r.status==='pending','Allocation request is no longer open');
 const a=r.allocation;
 const reason=str(c.reason||'',1500);
 const decision=decisionBy(identity,reason);
 const step=(stage:AllocationStage)=>{a.stage=stage;a.history.push({...decision,stage});};
 if(c.type==='openAllocation'||c.type==='rejectAllocationRequest'){
  must(mayPrepareAllocation(r,identity)&&(a.stage==='requested'||c.type==='rejectAllocationRequest'),'A different Finance officer must accept this request');
  if(c.type==='rejectAllocationRequest'){
   must(reason,'A rejection reason is required');
   r.status='rejected';r.decision=decision;step('rejected');
  }else{
   destination(s,a.rep);a.preparedBy=identity.id;step('preparing');
  }
  notice(s,r,c.type==='openAllocation'?'allocationPreparing':'allocationDeclined',[r.role],{reason});
  return s;
 }
 if(c.type==='submitAllocation'){
  destination(s,a.rep);
  must(mayPrepareAllocation(r,identity)&&['preparing','revision'].includes(a.stage),'This allocation is waiting for a Finance preparer');
  must(Array.isArray(c.commands)&&c.commands.length>=1&&c.commands.length<=2,'Invalid allocation batch');
  const commands=c.commands.map(command=>{
   must(command&&(command.type==='intake'||command.type==='action')&&command.action==='assign'&&command.rep===a.rep,
    'All devices must be allocated to the requested representative');
   return commandData(command);
  });
  const changes=propose(s,commands,identity);
  must(changes.length===a.count&&new Set(changes.map(ch=>ch.after.id)).size===changes.length&&
   new Set(changes.map(ch=>serialKey(ch.after.serial))).size===changes.length,'Scan the exact quantity requested');
  reserveChanges(s,changes,r.id);
  a.commands=commands;a.preparedBy=identity.id;r.changes=changes;
  must(!a.bank || changes.every(ch=>ch.after.bank===a.bank),'Scan devices from the requested bank');
  step('operations');
  audit(s,r,'requested',identity,reason||'Allocation ready for Operations review');
  notice(s,r,'allocationReady',['OperationsManagers']);
  return s;
 }
 if(c.type==='checkAllocation'||c.type==='declinePreparedAllocation'){
  must(mayCheckAllocation(r,identity),'Decision requires the other Finance officer');
  if(c.type==='declinePreparedAllocation'){
   must(reason,'A rejection reason is required');
   r.status='rejected';r.decision=decision;
   for(const ch of r.changes){ch.status='rejected';ch.decision=decision;}
   step('rejected');audit(s,r,'rejected',identity,reason);
   notice(s,r,'allocationDeclined',['OperationsManagers','FinanceLead','FinanceOfficer']);
  }else{
   destination(s,a.rep);step('operations');notice(s,r,'allocationReady',['OperationsManagers']);
  }
  return s;
 }
 must(mayReviewAllocation(r,identity),'Only a different Operations officer can review this allocation');
 if(c.type==='returnAllocation'){
  must(reason,'A rejection reason is required');
  for(const ch of r.changes){ch.status='rejected';ch.decision=decision;}
  step('revision');
  audit(s,r,'rejected',identity,reason);
  notice(s,r,'allocationRevision',['FinanceLead','FinanceOfficer']);
  return s;
 }
 must(c.type==='confirmAllocation','Invalid operation');destination(s,a.rep);
 for(const items of [c.scans,c.excluded]){
  must(Array.isArray(items)&&items.length<=200&&items.every(value=>typeof value==='string'&&value.trim()&&value.length<=150),'Invalid allocation scans');
 }
 const match=matchAllocationScans(r,c.scans,c.excluded);
 let verified=match.verified;
 let approvalReason=reason||'Approved';
 if(c.skipVerification===true){
  must(reason && !c.excluded.length,'Enter a reason to approve without serial verification');
  verified=r.changes;
  approvalReason='Approved without serial verification · '+reason;
 }else{
  must(verified.length&&!match.unexpected.length&&!match.invalidExclusions.length&&!match.missing.length,'Resolve unmatched serials before approving');
  must(!a.bank || (!c.excluded.length && new Set(c.scans.map(serialKey)).size===c.scans.length),'Resolve unmatched serials before approving');
  if(c.excluded.length)must(reason,'Enter a reason for excluding serials');
 }
 decision.reason=approvalReason;
 applySelected(s,r,a.commands!,verified,identity,decision.at);
 const verifiedIds=new Set(verified.map(ch=>ch.after.id));
 for(const ch of r.changes){
  ch.status=verifiedIds.has(ch.after.id)?'approved':'rejected';
  ch.decision=decision;
 }
 const rejected=r.changes.filter(ch=>ch.status==='rejected');
 r.status=rejected.length?'mixed':'approved';
 r.decision=decision;step('completed');
 audit(s,{...r,changes:verified},'approved',identity,approvalReason);
 if(rejected.length)audit(s,{...r,changes:rejected},'rejected',identity,reason);
 notice(s,r,'allocationApproved',['FinanceLead','FinanceOfficer']);
 return s;
}

const allocationCommands=new Set(['requestAllocation','openAllocation','rejectAllocationRequest','submitAllocation','checkAllocation','declinePreparedAllocation','returnAllocation','confirmAllocation']);

export function applyCommand(source:State,c:any,_actor:string,identity?:Identity):State{
 must(c&&typeof c==='object','Invalid operation');
 const permission=commandPermission(c);
 if(source.roleWorkflow&&permission)must(permitted(identity,permission),'This action is disabled for your account');
 const canEdit=identity?.canEdit===true;
 const manager=isManager(identity);
 if(c.type==='settings'){
  const authorized=source.roleWorkflow?identity?.role==='Owner'||(identity?.role==='OperationsManagers'&&canOpenPage(identity,'Representatives')&&['reps','repImport','staffActivity','supervisors'].includes(c.kind))
   :manager||canEdit;
  must(authorized,'Editing requires an authorized account');
  const next=execute(source,c,identity!.name);
  if(['reps','supervisors','staffActivity'].includes(c.kind)){
   const kind=c.kind==='staffActivity'?c.personType:c.kind;
   const people=(state:State)=>kind==='reps'?state.reps:state.supervisors||[];
   const before=people(source).find(p=>p.id===c.editId);
   const list=people(next);
   const after=c.editId?list.find(p=>p.id===c.editId)!:list[list.length-1];
   (next.orgHistory??=[]).unshift({at:new Date().toISOString(),actor:identity!.name,actorId:identity!.id,kind,
    reason:c.kind==='staffActivity'?c.reason.trim():'',before:structuredClone(before),after:structuredClone(after)});
  }
  for(const event of next.events.slice(0,next.events.length-source.events.length)){
   event.actorId=identity!.id;event.actorCode=identity!.code||identity!.id;if(manager){event.actorRole=identity.role;event.staffRole=identity.staffRole;}
  }
  return next;
 }
 must(manager,'A device manager or operations manager must perform this operation');
 if(!source.roleWorkflow)must(!isFinance(identity.role),'Activate the new roles first');
 if(c.type==='scanBatch'){
  must(Array.isArray(c.commands)&&c.commands.length>0&&c.commands.length<=200,'Invalid scan batch');
  let total=0;
  for(const item of c.commands){
   must(item?.type==='intake'||item?.type==='action','Invalid scan operation');
   total+=(item.type==='intake'?item.rows:item.ids)?.length||0;
  }
  must(total<=200,'Select up to 200 devices per batch');
  return c.commands.reduce((state,command)=>applyCommand(state,command,identity.name,identity),source);
 }
 if((c.type==='approve'||c.type==='reject')&&c.selections!==undefined){
  must(Array.isArray(c.selections)&&c.selections.length>0&&c.selections.length<=200,'Invalid decision selection');
  return c.selections.reduce((state,selection)=>applyCommand(state,{type:c.type,requestId:selection.requestId,deviceIds:selection.deviceIds,reason:c.reason},identity.name,identity),source);
 }
 const s=structuredClone(source);
 s.requests??=[];
 if(c.type==='correctIdentity'){
  must(identity.role==='Owner'&&s.roleWorkflow,'Only the owner can correct device identity.');
  const device=s.devices.find(d=>d.id===c.id);
  must(device&&!device.archived,'Device not found');
  must(c.expectedUpdated===device.updated,'Device state changed; reject this stale request and submit again');
  const before=structuredClone(device), values=c.values;
  const reason=str(c.reason||'',1500);must(reason,'A correction reason is required.');
  must(values&&typeof values==='object','TID, serial and model are required');
  const tid=str(values.tid),serial=str(values.serial),model=str(values.model),bank=str(values.bank);
  must(tid&&serial&&model&&s.banks.includes(bank),'TID, serial and model are required');
  must(tid!==device.tid||serial!==device.serial||model!==device.model||bank!==device.bank,'No identity changes.');
  must(!s.devices.some(d=>d.id!==device.id&&((d.bank===bank&&lower(d.tid)===lower(tid))||lower(d.serial)===lower(serial))),'TID or serial is already in use.');
  Object.assign(device,{tid,serial,model,bank,updated:new Date().toISOString()});
  if(serial!==before.serial)device.serials.push(serial);
  reserveChanges(s,[{before,after:device}]);
  s.events.unshift({id:crypto.randomUUID(),batch:crypto.randomUUID(),at:device.updated,actor:identity.name,actorId:identity.id,
    actorRole:identity.role,actorCode:identity.code,action:'Device identity correction',phase:'approved',note:reason,
    device:device.id,tid,before,after:structuredClone(device)});
  return s;
 }
 if(c.type==='withdrawRequest'){
  const request=s.requests?.find(item=>item.id===c.requestId);
  must(s.roleWorkflow&&request&&mayWithdraw(request,identity),'Only the submitter can withdraw an untouched pending request');
  const reason=typeof c.reason==='string'?c.reason.trim():'';
  must(reason&&reason.length<=1500,'Enter a withdrawal reason');
  const decision=decisionBy(identity,reason);
  const reviewers:ManagerRole[]=request.allocation?['FinanceLead','FinanceOfficer']:movementReviewers(request,s);
  request.status='withdrawn';
  request.decision=decision;
  for(const change of request.changes){
   change.status='withdrawn';
   change.decision=decision;
  }
  if(request.allocation){
   request.allocation.stage='withdrawn';
   request.allocation.history.push({...decision,stage:'withdrawn'});
  }
  audit(s,request,'withdrawn',identity,reason);
  notice(s,request,'withdrawn',reviewers,{reason,deviceCount:request.allocation?.count??request.changes.length});
  return s;
 }
 if(c.type==='readNotice'){
  const entry=visibleNotices(s,identity).find(item=>item.id===c.noticeId);
  must(entry,'Notification not found');
  if(!entry.readBy?.includes(identity.id))(entry.readBy??=[]).push(identity.id);
  return s;
 }
 if(allocationCommands.has(c.type)||c.type==='approve'||c.type==='reject'){
  const id=c.requestId||s.events.find(event=>event.id===c.eventId)?.requestId;
  const reviewKinds=['bankReview','financeReview','movementReview','allocationReview','allocationRevision','allocationReady'];
  const previous=id?visibleNotices(s,identity).filter(n=>n.requestId===id&&reviewKinds.includes(n.kind)):[];
  const next=allocationCommands.has(c.type)?allocationCommand(s,c,identity):decideMovement(s,c,identity);
  const remaining=next.requests?.find(r=>r.id===id);
  if(remaining?.allocation||remaining?.status!=='pending')for(const n of previous){
   if(!n.readBy?.includes(identity.id))(n.readBy??=[]).push(identity.id);
  }
  return next;
 }
 must(c.type==='intake'||c.type==='action','Invalid operation');
 if(c.type==='intake'){
  if(c.receivedOn!==undefined)must(validDay(c.receivedOn),'Enter a valid bank receipt date.');
  must(identity.role!=='OperationsManagers','Your role cannot submit this movement');
  if(!c.action && (c.rows?.length>1 || c.scans!==undefined) && s.roleWorkflow){
   const serials=new Set(c.rows.map(row=>serialKey(row.serial)));
   must(Array.isArray(c.scans)&&c.scans.length===c.rows.length&&new Set(c.scans.map(serialKey)).size===c.rows.length&&c.scans.every(serial=>serials.has(serialKey(serial))),'Resolve unmatched serials before approving');
  }
 }
 const command=commandData(c);
 if(s.roleWorkflow){
  must(c.type!=='intake'||!c.action,'Receive a bank batch separately');
  must(movementAllowed(s,identity,c.type==='intake'?'intake':c.action),'Your role cannot submit this movement');
  if(c.action==='maintenance')must(validDay(c.dueDate),'Enter a valid expected return date');
  if(c.action==='repairFailed')must(['serviceDamaged','outOfService'].includes(c.disposition),'Select the final service disposition.');
 }
 if(c.type==='action'&&['repair','repairFailed'].includes(c.action)){
  must(c.receipts&&typeof c.receipts==='object'&&!Array.isArray(c.receipts)&&Array.isArray(c.ids)&&
   Object.keys(c.receipts).length===c.ids.length,'Enter the repair result for each device.');
 }
 const changes=propose(s,[command],identity);
 reserveChanges(s,changes);
 const request:CustodyRequest={...identifyRequest(s,identity),command:structuredClone(command),changes};
 const ownerRecovery=s.roleWorkflow&&identity.role==='Owner'&&['restore','reopen'].includes(command.action);
 if(command.type==='action'&&(directServiceMovement(s,identity,command.action)||ownerRecovery)){
  const decision=decisionBy(identity,ownerRecovery?command.note:'Recorded directly by Operations');
  applySelected(s,request,[command],changes,identity,decision.at);
  request.status='approved';request.flow='movement';request.decision=decision;
  for(const change of changes){change.status='approved';change.decision=decision;}
  s.requests.unshift(request);
  audit(s,request,'approved',identity,decision.reason);
  return s;
 }
 if(s.roleWorkflow){
  request.flow=isBankReceipt(request)||isBankReturn(request)?'bank':'movement';
  if(isBankReturn(request))must(new Set(changes.map(ch=>ch.after.bank)).size===1,'Select devices from the same bank');
  const reviewers=movementReviewers(request,s);
  notice(s,request,request.flow==='bank'?'bankReview':request.command.action==='archive'?'movementReview':'financeReview',reviewers);
 }
 s.requests.unshift(request);
 audit(s,request,'requested',identity,str(command.note||'',1500));
 return s;
}

// Legacy rows with no phase are recorded movements. An explicit pending approval,
// proposal, rejection or representative-profile audit is not a confirmed movement.
export function confirmedMovement(event: Event) {
  return event.phase === 'approved' ||
    (!event.phase && !event.repAfter && !event.relatedEvent && event.approval?.status !== 'pending' &&
      !/^(requested|rejected|withdrawn):/i.test(event.action));
}
