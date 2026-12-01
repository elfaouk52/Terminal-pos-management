import React from 'react';
import {t,workspaceLocale} from './i18n';
import {isIncident,type IncidentEvidence} from './device-incidents';

export function IncidentFields({action,value,change}:{action:string;value:IncidentEvidence;change:(next:IncidentEvidence)=>void}){
  if(!isIncident(action))return null;
  const patch=(data:IncidentEvidence)=>change({...value,...data});
  if(action==='lost')return <fieldset><legend>{t('Loss notification')}</legend>
    <label><input type="checkbox" required checked={!!value.emailSent} onChange={e=>patch({emailSent:e.target.checked})}/> {t('Loss email sent')}</label>
    <label>{t('Email sender')}<input required maxLength={150} value={value.emailSender||''} onChange={e=>patch({emailSender:e.target.value})}/></label>
    <label>{t('Email time in Riyadh')}<input type="datetime-local" required value={value.emailAt?.slice(0,16)||''} onChange={e=>patch({emailAt:e.target.value?e.target.value+':00+03:00':''})}/></label>
  </fieldset>;
  if(action==='stolen')return <label>{t('Theft report number')}<input dir="auto" required maxLength={150} value={value.policeReport||''} onChange={e=>patch({policeReport:e.target.value})}/></label>;
  return <label><input required type="checkbox" checked={!!value.received} onChange={e=>patch({received:e.target.checked})}/> {t('Damaged device physically received')}</label>;
}

export function IncidentSummary({value}:{value?:IncidentEvidence}){
  if(!value)return null;
  if(value.emailAt)return <p>{t('Loss email sent')} · <bdi>{value.emailSender}</bdi> · {new Date(value.emailAt).toLocaleString(workspaceLocale(),{timeZone:'Asia/Riyadh'})}</p>;
  if(value.policeReport)return <p>{t('Theft report number')} · <bdi>{value.policeReport}</bdi></p>;
  return value.received?<p>{t('Damaged device physically received')}</p>:null;
}
