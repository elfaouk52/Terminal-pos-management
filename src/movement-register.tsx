import {roleTitle} from './account-permissions';
import React, {useState} from 'react';
import {ArrowLeftRight, Clock, Download, Search} from 'lucide-react';
import {t, workspaceLocale} from './i18n';
import {type Device, type Event, type State} from './engine';
import LastActionFilter, {noActionDateFilter} from './last-action-filter';
import {actionDateRange} from './last-action-date';
import {movementActionTitle, movementTitle} from './inventory-controls';
import {filterMovementRegister, movementTypes, type InventoryIndex, type MovementType} from './inventory-model';
import {type ActivityFocus} from './inventory-analytics';
import {movementRows, requestStatus} from './requests';
import {requestCode} from './workflow-rules';
import ReportExport from './report-export';

type Props = {
  state:State;index:InventoryIndex;focus:ActivityFocus;change:(focus:ActivityFocus)=>void;
  location:(device:Device)=>string;openDevice:(id:string)=>void;openRequest:(id:string)=>void;
  exportCSV:(name:string,rows:ReturnType<typeof movementRows>)=>void;
  approvalView:(event:Event)=>React.ReactNode;
};

export default function MovementRegister({state,index,focus,change,location,openDevice,openRequest,exportCSV,approvalView}:Props) {
  const [query,setQuery]=useState('');
  const [approval,setApproval]=useState('');
  const [page,setPage]=useState(0);
  const dates=focus.dates||noActionDateFilter;
  const range=actionDateRange(dates.period,dates.from,dates.to,Date.now());
  const ready=dates.period!=='custom'||!!range;
  const rows=ready?filterMovementRegister(state,index,{...focus,date:range,query,approval},movementActionTitle):[];
  const size=50, last=Math.max(0,Math.ceil(rows.length/size)-1), visible=Math.min(page,last);
  const banks=[...new Set([...state.banks,...state.events.map(event=>event.after.bank).filter(Boolean)])];
  const chosenDevice=index.devices.get(focus.device);
  const chosenRequest=index.requests.get(focus.request);
  function refine(next:ActivityFocus) {
    change(next);
    setPage(0);
  }
  function workbookRows(){
    const [header,...details]=movementRows(state,location,rows,movementActionTitle);
    return [[...header,t('Request code')],...details.map((row,i)=>{
      const request=index.requests.get(rows[i].requestId);
      return [...row,request?requestCode(request):''];
    })];
  }
  return <section className="panel movement-workspace">
    <div className="sectionhead">
      <div><h2>{t('Movement register')}</h2><p>{t('Recorded custody, inspections and serial replacements')}</p></div>
      <div className="batch-actions">
        <button disabled={!rows.length} onClick={()=>exportCSV('arrab-movements.csv',movementRows(state,location,rows))}>
          <Download size={16}/>{t('Export log')}
        </button>
        <ReportExport filename="arrab-movements.xlsx" title="Movement register" count={rows.length}
          getRows={workbookRows}/>
      </div>
    </div>
    <div className="toolbar">
      <label className="search"><Search size={16}/><input aria-label={t('Search movement, serial or request')}
        placeholder={t('Search movement, serial or request')} value={query} onChange={event=>{setQuery(event.target.value);setPage(0);}}/></label>
    </div><div className="filter-strip">    <LastActionFilter value={dates} onChange={next=>refine({...focus,dates:next})} label="Movement date"/><div className="toolbar">
      <label>{t('Bank')}<select value={focus.bank||''} onChange={event=>refine({...focus,bank:event.target.value})}>
        <option value="">{t('All banks')}</option>{banks.map(bank=><option key={bank} value={bank}>{t(bank)}</option>)}
      </select></label>
      <label>{t('Movement type')}<select value={focus.type||''} onChange={event=>refine({...focus,type:(event.target.value||undefined) as MovementType|undefined})}>
        <option value="">{t('All types')}</option>{movementTypes.map(type=><option key={type} value={type}>{movementTitle(type)}</option>)}
      </select></label>
      <label>{t('Approval')}<select value={approval} onChange={event=>{setApproval(event.target.value);setPage(0);}}>
        <option value="">{t('All approval statuses')}</option>{['pending','approved','rejected'].map(type=><option key={type} value={type}>{t(type)}</option>)}
      </select></label>
      <label className="movement-check"><input type="checkbox" checked={!!focus.confirmed} onChange={event=>refine({...focus,confirmed:event.target.checked})}/>{t('Confirmed movements only')}</label>
    </div>
    </div>{(focus.device||focus.request)&&<div className="toolbar">
      {focus.device&&<button onClick={()=>refine({...focus,device:undefined})}>{t('TID')} {chosenDevice?.tid||focus.device} ×</button>}
      {focus.request&&<button onClick={()=>refine({...focus,request:undefined})}>{t('Request code')} {chosenRequest?requestCode(chosenRequest):focus.request} ×</button>}
    </div>}
    <div className="timeline">
      {rows.slice(visible*size,(visible+1)*size).map(event=>{
        const request=index.requests.get(event.requestId);
        return <div className={'event '+requestStatus(state,event)} key={event.id}>
          <div className="eventicon"><ArrowLeftRight size={18}/></div>
          <div><b>{movementActionTitle(event.action)} <button className="textbutton mono" onClick={()=>openDevice(event.device)}>{event.tid}</button></b>
            <p>{event.note}</p><small>{event.before?location(event.before):t('Bank')} {t('→')} {location(event.after)} · {event.after.serial}</small>
            {request&&<button className="textbutton mono" onClick={()=>openRequest(request.id)}>{requestCode(request)}</button>}
            {approvalView(event)}
          </div>
          <time dateTime={event.at}>{new Date(event.at).toLocaleString(workspaceLocale(),{timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'})}
            <small>{event.actorRole&&t(roleTitle(event.staffRole||event.actorRole))+': '}{event.actor} · {t('Account code')}: {event.actorCode||t('Code not recorded')}</small></time>
        </div>;
      })}
      {!rows.length&&<div className="empty"><Clock size={32}/><h3>{t(ready?'No matching movements':'Choose both dates to analyze this period')}</h3></div>}
    </div>
    <div className="tablefoot">
      {rows.length} {t('Movement count')}
      <button disabled={!visible} onClick={()=>setPage(visible-1)}>{t('Previous')}</button>
      {t('Page')} {visible+1} {t('of')} {last+1}
      <button disabled={visible>=last} onClick={()=>setPage(visible+1)}>{t('Next')}</button>
    </div>
  </section>;
}
