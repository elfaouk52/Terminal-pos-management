import React,{useState} from 'react';
import {CalendarDays} from 'lucide-react';
import {t} from './i18n';
import type {Condition} from './engine';

export function ServiceDisposition({value,change}:{value:string;change:(value:string)=>void}){
  return <label>{t('Final service disposition')}<select required value={value} onChange={e=>change(e.target.value)}>
    <option value="">{t('Select…')}</option><option value="serviceDamaged">{t('Damaged after service')}</option>
    <option value="outOfService">{t('Out of service')}</option>
  </select></label>;
}

export function ServiceDate({value,change,required=false}:{value:string;change:(value:string)=>void;required?:boolean}){
  const format=(date:string)=>date?date.split('-').reverse().join('/'):'';
  const [draft,setDraft]=useState(()=>format(value));
  const [invalid,setInvalid]=useState(false);
  const picker=React.useRef<HTMLInputElement>(null);
  function type(raw:string){
    setDraft(raw);
    const parts=raw.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const iso=parts?parts[3]+'-'+parts[2]+'-'+parts[1]:'';
    const date=new Date(iso+'T00:00:00Z');
    const valid=Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===iso;
    setInvalid(!!raw&&!valid);change(valid?iso:'');
  }
  return <div className="service-date"><label>{t('Expected service return')}<input required={required} placeholder="DD/MM/YYYY" dir="ltr"
    value={draft} onChange={e=>type(e.target.value)} aria-invalid={invalid}/></label>
    <label className="service-calendar"><CalendarDays size={19}/><input ref={picker} type="date" value={value}
      aria-label={t('Choose return date')} onClick={()=>{try{picker.current?.showPicker();}catch{}}}
      onChange={e=>{setDraft(format(e.target.value));setInvalid(false);change(e.target.value);}}/></label>
    {invalid&&<small role="alert">{t('Enter a valid expected return date')}</small>}
  </div>;
}
export function ConditionDifference({sent,current}:{sent?:Condition;current:Condition}){
  if(!sent)return null;
  const changes=[
    sent.charger!==current.charger?[t('Charger'),t(sent.charger?'Included':'Missing'),t(current.charger?'Included':'Missing')]:null,
    sent.screen!==current.screen?[t('Screen'),t(sent.screen),t(current.screen)]:null,
    sent.damage!==current.damage?[t('Other damage'),sent.damage||'—',current.damage||'—']:null,
  ].filter((change):change is string[]=>!!change);
  return changes.length?<div className="warningbox" role="status"><strong>{t('Changes since dispatch')}</strong>
    {changes.map(([label,before,after])=><div key={label}>{label} · {before} → {after}</div>)}</div>:null;
}
