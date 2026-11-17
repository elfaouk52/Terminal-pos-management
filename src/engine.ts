export type Condition={charger:boolean;screen:string;damage:string};
export type Device={id:string;tid:string;serial:string;model:string;bank:string;warehouse:string;rep:string;status:string;condition:Condition;archived:boolean;created:string;updated:string;serials:string[]};
export type Rep={id:string;name:string;region:string;code?:string;phone?:string;city?:string};
export type ManagerRole='DeviceManagers'|'OperationsManagers';
export type Identity={id:string;name:string;role:ManagerRole|null};
export type Approval={status:'pending'|'approved';requestedBy:string;requestedRole:ManagerRole;approvedBy?:string;approvedName?:string;approvedAt?:string;approvedRole?:ManagerRole};
export type Event={id:string;batch:string;at:string;actor:string;action:string;device:string;tid:string;note:string;before:Device|null;after:Device;approval?:Approval;relatedEvent?:string};
export type State={devices:Device[];events:Event[];reps:Rep[];regions:string[];banks:string[];warehouses:string[]};
export const emptyState=():State=>({devices:[],events:[],reps:[],regions:['Central','Western','Eastern','Southern','Northern'],banks:['SNB','Al Rajhi'],warehouses:['Main warehouse']});
export const labels:Record<string,string>={warehouse:'In warehouse',assigned:'With representative',maintenance:'Under maintenance',terminated:'Terminated'};
export const actions:Record<string,string>={assign:'Assign from warehouse',warehouse:'Return to warehouse',maintenance:'Send to maintenance',repair:'Receive from maintenance',terminate:'Return to bank',inspect:'Update condition',archive:'Move to trash',restore:'Restore device'};
function must(v:any,msg:string):asserts v {if(!v)throw Error(msg)}
function str(v:any,max=150){must(typeof v==='string','Invalid text field');must(v.length<=max,'Text is too long');return v.trim()}
function condition(v:any):Condition{must(v&&typeof v.charger==='boolean','Record charger status');must(['Good','Cracked','Broken'].includes(v.screen),'Select screen condition');return {charger:v.charger,screen:v.screen,damage:str(v.damage,1000)}}
export function applyCommand(source:State,c:any,actor:string,identity:Identity={id:actor,name:actor,role:'DeviceManagers'}):State{
 must(c&&typeof c==='object','Invalid operation');
 const controlled=c.type==='intake'||c.type==='approve'||c.type==='action';
 if(controlled)must(identity.role,'A device manager or operations manager must perform this operation');
 const s=structuredClone(source),now=new Date().toISOString(),batch=crypto.randomUUID();
 const log=(action:string,before:Device|null,after:Device,note:string)=>s.events.unshift({id:crypto.randomUUID(),batch,at:now,actor,action,device:after.id,tid:after.tid,note,before:before?structuredClone(before):null,after:structuredClone(after),...(controlled&&c.type!=='approve'?{approval:{status:'pending',requestedBy:identity.id,requestedRole:identity.role!}}:{})});
 if(c.type==='approve'){
  const event=s.events.find(e=>e.id===c.eventId);must(event?.approval,'Approval request not found');
  const approval=event.approval;must(approval.status==='pending','Already approved');
  must(approval.requestedBy!==identity.id,'You cannot approve your own operation');
  must(approval.requestedRole!==identity.role,'Approval must come from the other manager role');
  approval.status='approved';approval.approvedBy=identity.id;approval.approvedName=actor;approval.approvedAt=now;approval.approvedRole=identity.role!;
  log('Manager approval',event.before,event.after,`Approved ${event.action} (${event.id}) by ${event.actor}`);
  s.events[0].relatedEvent=event.id;
  return s;
 }
 if(c.type==='settings'){
  const name=str(c.name);must(name,'Name is required');
  if(c.kind==='reps'){must(s.regions.includes(c.region),'Select a valid region');must(!s.reps.some(r=>r.name.toLowerCase()===name.toLowerCase()),'Representative already exists');const code=str(c.code||'',50),phone=str(c.phone||'',30),city=str(c.city||'',100);
   must(code&&phone&&city,'Representative code, phone and city are required');
   must(/^[+0-9() -]{7,30}$/.test(phone),'Enter a valid phone number');
   must(!s.reps.some(r=>r.id!==c.id&&r.code?.toLowerCase()===code.toLowerCase()),'Representative code already exists');
   s.reps.push({id:crypto.randomUUID(),name,region:c.region,code,phone,city});}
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

