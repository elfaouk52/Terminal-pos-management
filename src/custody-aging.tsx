import React,{useMemo,useState} from 'react';
import {confirmedMovement,type State} from './engine';
import {t,workspaceLocale} from './i18n';
import ReportExport from './report-export';

export function custodyAges(state:State,now=Date.now()){
  const handovers=new Map<string,{rep:string;at:string}>();
  for(const event of state.events){
    if(!confirmedMovement(event)||!event.after.rep||event.after.rep===event.before?.rep||event.after.status!=='assigned')continue;
    const last=handovers.get(event.device);
    if(!last||last.at<event.at)handovers.set(event.device,{rep:event.after.rep,at:event.at});
  }
  return state.devices.filter(d=>!d.archived&&d.rep&&['maintenance','assigned'].includes(d.status)).map(device=>{
    const last=handovers.get(device.id),at=last?.rep===device.rep?last.at:undefined;
    return {device,at,days:at?Math.max(0,Math.floor((now-Date.parse(at))/86400000)):undefined};
  }).sort((a,b)=>(b.days??-1)-(a.days??-1));
}
export default function CustodyAging({state,open}:{state:State;open:(id:string)=>void}){
  const [threshold,setThreshold]=useState('30');
  const ages=useMemo(()=>custodyAges(state),[state]);
  const reps=new Map(state.reps.map(r=>[r.id,r.name]));
  const rows=ages.filter(row=>row.days!==undefined&&row.days>=Number(threshold));
  const missing=ages.filter(row=>row.days===undefined).length;
  return <section className="panel"><div className="sectionhead"><h2>{t('Age of representative custody')}</h2>
    <ReportExport filename="arrab-custody-age.xlsx" title="Custody age" count={rows.length} getRows={()=>[
     ['TID','Serial','Representative','Last confirmed handover','Days in custody'].map(t),...rows.map(({device,at,days})=>[device.tid,device.serial,t(reps.get(device.rep)||''),at,days])
    ]}/></div><div className="toolbar"><label>{t('Minimum days in custody')}<input type="number" min={0} max={99999} value={threshold} onChange={e=>setThreshold(e.target.value.replace(/[^0-9]/g,'').slice(0,5))}/></label>
    <b>{rows.length} {t('Devices')}</b></div>
    {!!missing&&<p className="service-hint">{t('Handover date not recorded')} · {missing}</p>}
    {rows.length>0&&<div className="tablewrap"><table><thead><tr>{['Serial','Representative','Last confirmed handover','Days in custody'].map(h=><th key={h}>{t(h)}</th>)}</tr></thead><tbody>{rows.slice(0,10).map(({device,at,days})=><tr key={device.id}>
    <td><button className="textbutton mono" onClick={()=>open(device.id)}>{device.serial}</button></td><td>{t(reps.get(device.rep)||'')}</td>
    <td>{new Date(at!).toLocaleDateString(workspaceLocale(),{timeZone:'Asia/Riyadh'})}</td><td>{days}</td></tr>)}</tbody></table></div>}</section>;
}
