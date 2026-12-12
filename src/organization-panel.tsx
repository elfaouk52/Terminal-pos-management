import React,{useState} from 'react';
import type {State} from './engine';
import {t} from './i18n';

export function SupervisorSelect({state,region,id}:{state:State;region:string;id:string}){
 const current=state.reps.find(r=>r.id===id)?.supervisorId;
 return <label>{t('Supervisor')}<select key={region+id} name="supervisorId" defaultValue={current||''}>
  <option value="">{t('No supervisor')}</option>
  {state.supervisors?.filter(p=>p.region===region&&(p.active!==false||p.id===current)).map(p=>
   <option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}
 </select></label>;
}

export function OrganizationPanel({state,busy,save}:{state:State;busy:boolean;save:(command:any)=>unknown}){
 const [editId,edit]=useState('');
 const [personId,select]=useState('');
 const supervisors=state.supervisors||[];
 const current=supervisors.find(p=>p.id===editId);
 const person=supervisors.find(p=>p.id===personId)||state.reps.find(p=>p.id===personId);
 return <details className="panel"><summary>{t('Supervisors and activity')} ({supervisors.length})</summary>
  <label>{t('Supervisor')}<select value={editId} onChange={e=>edit(e.target.value)}>
   <option value="">{t('New supervisor')}</option>
   {supervisors.map(p=><option value={p.id} key={p.id}>{p.name} · {t(p.region)} · {p.code}</option>)}
  </select></label>
  <form className="formgrid" key={editId+supervisors.length} onSubmit={e=>{
   e.preventDefault();
   const fields=new FormData(e.currentTarget);
   if(!busy)void save({type:'settings',kind:'supervisors',editId,name:fields.get('name'),code:fields.get('code'),region:fields.get('region')});
  }}>
   <label>{t('Name')}<input required maxLength={100} name="name" defaultValue={current?.name}/></label>
   <label>{t('Code')}<input required maxLength={50} name="code" defaultValue={current?.code}/></label>
   <label>{t('Region')}<select name="region" required defaultValue={current?.region||''}>
    <option value="">{t('Select…')}</option>{state.regions.map(r=><option key={r} value={r}>{t(r)}</option>)}
   </select></label>
   <button disabled={busy} className="primary">{t('Save')}</button>
  </form>
  <form className="formgrid" onSubmit={e=>{
   e.preventDefault();
   if(person&&!busy)void save({type:'settings',kind:'staffActivity',personType:supervisors.some(p=>p.id===personId)?'supervisors':'reps',
    editId:personId,active:person.active===false,reason:new FormData(e.currentTarget).get('reason')});
  }}>
   <label>{t('Change activity')}<select required value={personId} onChange={e=>select(e.target.value)}>
    <option value="">{t('Select…')}</option>
    {[supervisors,state.reps].map((group,i)=><optgroup key={i} label={t(i?'Representatives':'Supervisor')}>
     {group.map(p=><option key={p.id} value={p.id}>{p.name} · {p.code} · {t(p.active===false?'Inactive':'Active')}</option>)}
    </optgroup>)}
   </select></label>
   <label>{t('Reason')}<input key={personId+String(person?.active)} name="reason" maxLength={300} required/></label>
   <button disabled={!person||busy}>{t(person?.active===false?'Activate':'Deactivate')}</button>
  </form>
  <p>{t('Deactivation blocks new assignments and preserves current custody.')}</p>
  <details><summary>{t('Organization history')}</summary>
   {state.orgHistory?.slice(0,50).map((entry,i)=><p key={i}>{entry.at} · {entry.actor} · {entry.after.name} · {t(entry.after.region)} · {t(entry.after.active===false?'Inactive':'Active')} · {entry.reason}</p>)}
  </details>
 </details>;
}
