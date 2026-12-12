import type {State,Rep} from './engine';

export type Supervisor={id:string;code:string;name:string;region:string;active?:boolean};
export type OrgEvent={at:string;actor:string;actorId:string;reason:string;kind:string;before?:Supervisor|Rep;after:Supervisor|Rep};

export function isAssignable(state:State,rep:Rep){
  return rep.active!==false && (!rep.supervisorId || !!state.supervisors?.some(
    person=>person.id===rep.supervisorId && person.region===rep.region && person.active!==false));
}

export function destination(state:State,id:string){
  const rep=state.reps.find(person=>person.id===id);
  if(!rep)throw Error('Select representative');
  if(!isAssignable(state,rep))throw Error('Representative or supervisor is inactive');
  const supervisor=state.supervisors?.find(person=>person.id===rep.supervisorId);
  return {name:rep.name,code:rep.code,region:rep.region,supervisorId:rep.supervisorId,supervisorName:supervisor?.name};
}

export function validateLink(s:State,rep:Rep,existing?:Rep){
  if(!rep.supervisorId)return;
  const supervisor=s.supervisors?.find(person=>person.id===rep.supervisorId);
  if(!supervisor || supervisor.region!==rep.region || (supervisor.active===false && existing?.supervisorId!==rep.supervisorId))
    throw Error('Choose an active supervisor in the same region');
}

export function updateOrganization(s:State,c:any){
  if(c.kind==='staffActivity'){
    if(!['reps','supervisors'].includes(c.personType)||typeof c.active!=='boolean')throw Error('Invalid operation');
    const list=c.personType==='reps'?s.reps:s.supervisors;
    const person=list?.find(p=>p.id===c.editId);
    if(!person || (person.active!==false)===c.active)throw Error('Invalid operation');
    if(typeof c.reason!=='string'||!c.reason.trim()||c.reason.length>300)throw Error('Enter a reason for the change');
    person.active=c.active;
    return;
  }
  const list=s.supervisors??=[];
  const existing=c.editId?list.find(p=>p.id===c.editId):undefined;
  if(c.editId&&!existing)throw Error('Invalid operation');
  if(typeof c.name!=='string'||!c.name.trim()||c.name.length>100||typeof c.code!=='string'||!c.code.trim()||c.code.length>50||!s.regions.includes(c.region))
    throw Error('Enter supervisor name, code and region');
  const code=c.code.trim();
  if(list.some(p=>p!==existing&&p.code.toLowerCase()===code.toLowerCase()))throw Error('Supervisor code already exists');
  if(existing&&existing.region!==c.region&&s.reps.some(p=>p.supervisorId===existing.id))throw Error('Reassign linked representatives first');
  const fields={code,name:c.name.trim(),region:c.region};
  if(existing)Object.assign(existing,fields);
  else list.push({...fields,id:crypto.randomUUID()});
}
