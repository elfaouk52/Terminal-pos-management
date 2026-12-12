import {ActorLabel,actorDisplay} from './actor-display';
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
  const range=focus.reportRange??actionDateRange(dates.period,dates.from,dates.to,Date.now());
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
  const hasFilters=!!(query||approval||focus.bank||focus.type||focus.device||focus.request||focus.confirmed||dates.period!=='all');
  function clear(){setQuery('');setApproval('');refine({});}
  function workbookRows(){
    const header=['Time UTC','TID','Previous serial','Serial','Bank','Model','Event','Phase','From','Proposed / applied destination',
      'Note','Actor','Actor role','Actor code','Request code','Request status','Decision by','Decision reason','Email sender','Loss email time (UTC)','Theft report number','Damaged device physically received'];
    return [header.map(t),...rows.map(event=>{
      const request=index.requests.get(event.requestId);
      const decision=request?.changes.find(change=>change.after.id===event.device)?.decision??request?.decision;
      const actor=actorDisplay(event);
      const evidence=request?.command.evidence;
      return [event.at,event.tid,event.before?.serial,event.after.serial,t(event.after.bank),event.after.model,movementActionTitle(event.action),t(event.phase||'Historical record'),
        event.before?location(event.before):t('Bank'),location(event.after),event.note,actor.name,actor.role,
        event.actorCode&&event.actorCode!==event.actorId?event.actorCode:'',request?requestCode(request):'',t(requestStatus(state,event)),
        decision?actorDisplay(decision).name:'',decision?.reason,evidence?.emailSender,evidence?.emailAt,evidence?.policeReport,evidence?.received?t('Yes'):''];
    })];
  }
  return <section className="panel movement-workspace">
    <div className="sectionhead">
      <div><h2>{t('Movement register')}</h2><p>{t('Recorded custody, inspections and serial replacements')}</p></div>
      <div className="batch-actions">
        <button disabled={!rows.length} onClick={()=>exportCSV('arrab-movements.csv',workbookRows())}>
          <Download size={16}/>{t('Export log')}
        </button>
        <ReportExport filename="arrab-movements.xlsx" title="Movement register" count={rows.length}
          getRows={workbookRows}/>
      </div>
    </div>
    <div className="toolbar">
      <label className="search"><Search size={16}/><input aria-label={t('Search movement, serial or request')}
        placeholder={t('Search movement, serial or request')} value={query} onChange={event=>{setQuery(event.target.value);setPage(0);}}/></label>
    </div><div className="filter-strip">    <LastActionFilter value={dates} onChange={next=>refine({...focus,dates:next,reportRange:undefined})} label="Movement date"/><div className="toolbar">
      <label>{t('Bank')}<select value={focus.bank||''} onChange={event=>refine({...focus,bank:event.target.value})}>
        <option value="">{t('All banks')}</option>{banks.map(bank=><option key={bank} value={bank}>{t(bank)}</option>)}
      </select></label>
      <label>{t('Movement type')}<select value={focus.type||''} onChange={event=>refine({...focus,type:(event.target.value||undefined) as MovementType|undefined})}>
        <option value="">{t('All types')}</option>{movementTypes.map(type=><option key={type} value={type}>{movementTitle(type)}</option>)}
      </select></label>
      <label>{t('Approval')}<select value={approval} onChange={event=>{setApproval(event.target.value);setPage(0);}}>
        <option value="">{t('All approval statuses')}</option>{['pending','approved','rejected','withdrawn'].map(type=><option key={type} value={type}>{t(type)}</option>)}
      </select></label>
      <label className="movement-check"><input type="checkbox" checked={!!focus.confirmed} onChange={event=>refine({...focus,confirmed:event.target.checked})}/>{t('Confirmed movements only')}</label>
      {hasFilters&&<button onClick={clear}>{t('Clear filters')}</button>}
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
            <small><ActorLabel record={event}/> · {t('Account code')}: {event.actorCode||t('Code not recorded')}</small></time>
        </div>;
      })}
      {!rows.length&&<div className="empty"><Clock size={32}/><h3>{t(!ready?'Choose both dates to analyze this period':state.events.length?'No matching movements':'No movements have been recorded yet.')}</h3></div>}
    </div>
    <div className="tablefoot">
      <span role="status" className="results-count">{rows.length} {t('Movement count')}</span>
      <button disabled={!visible} onClick={()=>setPage(visible-1)}>{t('Previous')}</button>
      {t('Page')} {visible+1} {t('of')} {last+1}
      <button disabled={visible>=last} onClick={()=>setPage(visible+1)}>{t('Next')}</button>
    </div>
  </section>;
}
