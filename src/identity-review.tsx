import React,{useState} from 'react';
import {confirmedMovement,type Device,type State} from './engine';
import {t} from './i18n';

type IdentityFields=Pick<Device,'bank'|'model'|'tid'|'serial'>;
const keys=['tid','serial','model','bank'] as const;
const names={tid:'TID',serial:'Serial',model:'Model',bank:'Bank'};

export function recordedIdentity(state:State,device:Device):IdentityFields|undefined{
  const reference=state.events.find(event=>event.device===device.id&&confirmedMovement(event)&&
    (event.before===null||event.action==='Device identity correction'));
  return reference?.after;
}
export function IdentityReview({state,device,save,busy}:{state:State;device:Device;save:(command:any)=>Promise<boolean>;busy:boolean}){
  const baseline=recordedIdentity(state,device);
  const [form,setForm]=useState<IdentityFields>({tid:device.tid,serial:device.serial,bank:device.bank,model:device.model});
  const [reason,setReason]=useState('');
  const changed=keys.some(key=>form[key].trim()!==device[key]);
  return <details className="identity-review"><summary>{t('Correct device identity')}</summary>
    <form onSubmit={async event=>{event.preventDefault();if(await save({type:'correctIdentity',id:device.id,expectedUpdated:device.updated,values:form,reason}))setReason('');}}>
      {baseline&&<p>{t('Recorded identity')} · {keys.map(key=><bdi key={key}>{baseline[key]} </bdi>)}</p>}
      <div className="formgrid">{keys.map(key=><label key={key}>{t(names[key])}{key==='bank'?
        <select value={form.bank} onChange={e=>setForm({...form,bank:e.target.value})}>{state.banks.map(bank=><option value={bank} key={bank}>{t(bank)}</option>)}</select>:
        <input required maxLength={150} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>)}</div>
      <label>{t('Reason for correction')}<textarea required maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <button type="submit" disabled={busy||!changed||!reason.trim()}>{t('Save correction')}</button>
    </form></details>;
}
