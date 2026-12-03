import {ServiceDate,ServiceDisposition,ConditionDifference} from './service-visit-fields';
import {currentCondition,daysUntilServiceReturn,riyadhDate,serviceOrigin} from './engine';
import {t,workspaceLocale} from './i18n';
import React, {useState} from 'react';
import {actions,confirmedMovement,Condition, Device, Event, State, isMaintenanceOverdue} from './engine';
import {itemStatus} from './requests';
import ReportExport from './report-export';

import {blankReceipt,receiptValues,ServiceFields,ReceiptSummary} from './service-fields';

type Props = {
  state: State;
  canEdit: boolean;
  busy: boolean;
  submit: (command: any) => Promise<boolean>;
  viewDevice: (id: string) => void;
};

const finalStatus=(status:string)=>status==='serviceDamaged'?'Damaged after service':status==='outOfService'?'Out of service':'Still faulty';
const statusLabels = {
  open: 'In service',
  unrepaired: 'Still faulty',
  repaired: 'Received from service',receivedFaulty:'Received — still faulty',
};

export function isServiceReturn(event: Event) {
  return event.before?.status === 'maintenance' && ['warehouse','assigned'].includes(event.after.status)
    && (event.phase === 'approved' || (!event.phase && event.action === 'Receive from maintenance'));
}

export function serviceOutcome(event:Event){
  if(isServiceReturn(event))return event.after.service?.receipt?.operating==='faulty'?'receivedFaulty':'repaired';
  if(confirmedMovement(event)&&event.before?.status==='maintenance'&&
     event.action.replace(/^(approved):\s*/,'')===actions.repairFailed)return 'unrepaired';
}

export function sortedActiveRepairs(devices: Device[], today=riyadhDate()) {
  return devices.filter(d => !d.archived && d.status === 'maintenance').sort((a,b) => {
    const priority = Number(isMaintenanceOverdue(b,today)) - Number(isMaintenanceOverdue(a,today));
    return priority || (a.service?.dueDate || '9999').localeCompare(b.service?.dueDate || '9999')
      || a.tid.localeCompare(b.tid);
  });
}

type FollowUpAction = 'repair' | 'repairFailed' | 'inspect';

function FollowUp({device,warehouses,needsWarehouse,direct,busy,submit,cancel}: {
  device:Device;
  warehouses:string[];
  needsWarehouse:boolean;direct:boolean;
  busy:boolean;
  submit:Props['submit'];
  cancel:()=>void;
}) {
  const [action,setAction] = useState<FollowUpAction>('repair');
  const [warehouse,setWarehouse] = useState(warehouses[0] || '');
  const [disposition,setDisposition]=useState('');
  const [dueDate,setDueDate] = useState(device.service?.dueDate || '');
  const [serial,setSerial] = useState(device.serial);
  const [condition,setCondition] = useState<Condition>(currentCondition(device.condition));
  const [validation,setValidation]=useState('');
  const [receipt,setReceipt]=useState(blankReceipt);
  const [note,setNote] = useState('');

  async function onSubmit(event:React.FormEvent) {
    event.preventDefault();
    setValidation('');
    let details;
    if(action!=='inspect'){
      try{details=receiptValues(receipt);}catch(e){setValidation((e as Error).message);return;}
    }
    const command = {
      type:'action', ids:[device.id], action, condition, note:note.trim(),...(action==='repairFailed'&&direct?{disposition}:{}),
      ...(action!=='inspect'?{receipts:{[device.id]:details}}:{}),
      ...(action==='repair' ? {warehouse, serial:serial.trim()} : dueDate ? {dueDate} : {}),
    };
    if(await submit(command)) cancel();
  }

  const panel=React.useRef<HTMLElement>(null);
  React.useEffect(()=>{panel.current?.focus();panel.current?.scrollIntoView({block:'start'});},[]);
  return <section ref={panel} tabIndex={-1} className="panel service-editor"><div className="sectionhead"><h2>{t("Service update ·")} {device.tid}</h2></div>
    {direct&&action!=='inspect'&&<p className="service-hint">{t('Operations records this service movement immediately. Custody stays with its current holder.')}</p>}
    <form onSubmit={onSubmit} style={{padding:'0 20px 20px'}}>
      <div className="formgrid">
        <label>{t("Service action")}<select value={action} onChange={e=>{setAction(e.target.value as FollowUpAction);if(e.target.value==='repairFailed')setReceipt(old=>({...old,operating:'faulty'}));}}>
          <option value="repair">{t("Receive from maintenance")}</option>
          <option value="repairFailed">{t("Repair declined / still faulty")}</option>
          <option value="inspect">{t("Update follow-up date")}</option>
        </select></label>
        {action==='repair' ? <>
          {needsWarehouse&&<label>{t("Receiving warehouse")}<select required value={warehouse} onChange={e=>setWarehouse(e.target.value)}>
            {warehouses.map(w=><option key={w} value={w}>{t(w)}</option>)}
          </select></label>}
          <label>{t("Returned serial")}<input readOnly={direct} required maxLength={150} value={serial} onChange={e=>setSerial(e.target.value)}/></label>
        </> : action==='repairFailed'&&direct?<ServiceDisposition value={disposition} change={setDisposition}/>:<ServiceDate value={dueDate} change={setDueDate} required={action==='inspect'}/>}
        {action!=='inspect'&&<ConditionDifference sent={device.service?.dispatchCondition??device.condition} current={condition}/>} 
        <label>{t("Screen")}<select value={condition.screen} onChange={e=>setCondition({...condition,screen:e.target.value})}>
          {['Good','Broken'].map(s=><option key={s} value={s}>{t(s)}</option>)}
        </select></label>
        <label>{t("Charger")}<select value={condition.charger?'included':'missing'} onChange={e=>setCondition({...condition,charger:e.target.value==='included'})}>
          <option value="included">{t("Included")}</option><option value="missing">{t("Missing")}</option>
        </select></label>
        <label>{t("Other damage")}<input maxLength={1000} value={condition.damage} onChange={e=>setCondition({...condition,damage:e.target.value})}/></label>
        {action!=='inspect'&&<ServiceFields failed={action==='repairFailed'} value={receipt} onChange={setReceipt}/>}
        <label>{action==='repairFailed'?t('Reason repair could not be completed'):t('Service note / reference')}
          <input required maxLength={1500} value={note} onChange={e=>setNote(e.target.value)}/>
        </label>
      </div>
      {validation&&<p className="field-error" role="alert">{t(validation)}</p>}
      <div className="modalfoot"><button type="button" disabled={busy} onClick={cancel}>{t("Cancel")}</button>
        <button className="primary" disabled={busy||!note.trim()} type="submit">{t(direct&&action!=='inspect'?'Save record':'Submit for approval')}</button>
      </div>
    </form>
  </section>;
}

function formatDay(value?:string) {
  return value ? new Intl.DateTimeFormat(workspaceLocale(),{timeZone:'Asia/Riyadh',dateStyle:'medium'}).format(new Date(value)) : '—';
}

export default function Maintenance({state,canEdit,busy,submit,viewDevice}:Props) {
  const [filter,setFilter] = useState('active');
  const [search,setSearch] = useState('');
  const [approval,setApproval] = useState('all');
  const [editing,setEditing] = useState('');
  const [page,setPage] = useState(0);
  const latest = new Map<string,string>();
  const pending = new Set<string>();
  for(const request of state.requests || []) {
    for(const change of request.changes) {
      const id = change.after.id, status = itemStatus(request,change);
      if(!latest.has(id)) latest.set(id,status);
      if(status==='pending') pending.add(id);
    }
  }
  const searchTerm = search.trim().toLowerCase();
  const matches = (d:Device) => [d.tid,d.serial,d.bank,d.model,...d.serials].some(v=>v.toLowerCase().includes(searchTerm));
  const today=riyadhDate();
  const relativeDay=new Intl.RelativeTimeFormat(workspaceLocale(),{numeric:'auto'});
  const current=React.useMemo(()=>sortedActiveRepairs(state.devices,today),[state.devices,today]);
  const history = state.events.filter(isServiceReturn);
  const outcomes=state.events.filter(e=>!!serviceOutcome(e));
  const historical=filter==='history'||filter==='repaired';
  const dateLabel=historical?(filter==='history'?'Service update date':'Received'):'Sent';
  const rows = historical ? (filter==='history'?outcomes:history).filter(e=>matches(e.after)&&(approval==='all'||e.phase===approval)).map(e=>({
    key:e.id, device:e.after, status:serviceOutcome(e)!, date:e.at, note:e.after.service?.note || e.note,
    decision:e.phase || 'Historical', overdue:false, days:undefined,
  })) : current.filter(d=>matches(d)&&(approval==='all'||latest.get(d.id)===approval)
      &&(filter==='active'||(filter==='overdue'?isMaintenanceOverdue(d,today):d.service?.status==='unrepaired')))
    .map(device=>({key:device.id,device,status:device.service?.status==='unrepaired'?'unrepaired' as const:'open' as const,
      date:device.service?.sentAt,note:device.service?.note,decision:latest.get(device.id),overdue:isMaintenanceOverdue(device,today),days:daysUntilServiceReturn(device.service?.dueDate,today)}));
  const size=50, last=Math.max(0,Math.ceil(rows.length/size)-1), visiblePage=Math.min(page,last);
  const editDevice=current.find(d=>d.id===editing);
  function reportRows() {
    const headers = ['TID', 'Serial', 'Model', 'Bank', 'Service status', 'Overdue',
      filter==='history'?'Service update (UTC)':filter==='repaired'?'Received (UTC)':'Sent (UTC)', 'Expected return', ...(historical?[]:['Days until expected return']), 'Screen', 'Charger',
      'Other damage', 'Service note', 'Service reference','Repair result / work performed', 'Condition after service', 'Repair cost (SAR)', 'Approval'];
    return [headers.map(t), ...rows.map(({device,status,overdue,date,note,decision,days})=>[
      device.tid, device.serial, device.model, t(device.bank), t(device.service?.resolvedAt&&status==='unrepaired'?finalStatus(device.status):statusLabels[status]), t(overdue?'Yes':'No'),
      date, device.service?.dueDate, ...(historical?[]:[days]), t(device.condition.screen), t(device.condition.charger?'Included':'Missing'),
      device.condition.damage, note, device.service?.receipt?.reference||note,device.service?.receipt?.work,
      device.service?.receipt?t(device.service.receipt.operating==='working'?'Working':'Still faulty'):undefined,
      device.service?.receipt?.costSar??undefined, decision&&t(decision==='Historical'?'Historical record':decision),
    ])];
  }
  return <section>
    {editDevice&&canEdit&&!pending.has(editDevice.id)&&<FollowUp key={editDevice.id} device={editDevice} warehouses={state.warehouses} direct={!!state.roleWorkflow} needsWarehouse={!state.roleWorkflow||(!serviceOrigin(state,editDevice).rep&&!serviceOrigin(state,editDevice).warehouse)}
      busy={busy} submit={submit} cancel={()=>setEditing('')}/>}
    <div className="panel service-register">
      <div className="sectionhead"><h2>{t("Maintenance register")}</h2>
        <ReportExport filename="arrab-maintenance.xlsx" title="Maintenance" count={rows.length} getRows={reportRows}/>
      </div>
      <div className="toolbar"><input aria-label={t("Search maintenance")} placeholder={t("Search TID, serial, model or bank")} value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/>
      </div><div className="filter-strip">      <div className="toolbar" role="group" aria-label={t("Maintenance view")}>
        {[
          ['active','In maintenance',current.length],
          ['overdue','Overdue',current.filter(d=>isMaintenanceOverdue(d,today)).length],
          ['unrepaired','Still faulty',current.filter(d=>d.service?.status==='unrepaired').length],
          ['repaired','Repair returns',history.length],['history','Service outcome history',outcomes.length],
        ].map(([id,title,count])=><button key={id} className={filter===id?'primary':''} aria-pressed={filter===id}
          onClick={()=>{setFilter(String(id));setEditing('');setPage(0)}}>{t(String(title))} ({count})</button>)}
      </div>
      <div className="toolbar">        <select aria-label={t("Maintenance approval status")} value={approval} onChange={e=>{setApproval(e.target.value);setPage(0)}}>
          <option value="all">{t("All approval statuses")}</option>{['pending','approved','rejected'].map(s=><option key={s} value={s}>{t(s)}</option>)}
        </select>
      </div>
      </div><div className="tablewrap mobile-records"><table><thead><tr><th>{t("Terminal / serial")}</th><th>{t("Service status")}</th>
        <th>{t(dateLabel)}</th><th>{t("Expected return")}</th><th>{t("Condition")}</th><th>{t("Service note")}</th><th>{t("Approval")}</th><th/></tr></thead>
        <tbody>{rows.slice(visiblePage*size,(visiblePage+1)*size).map(row=><tr key={row.key}>
          <td data-label={t('Terminal / serial')}><button className="textbutton mono" onClick={()=>viewDevice(row.device.id)}>{row.device.tid}</button><small>{row.device.serial}</small>{!historical&&canEdit&&<button className="service-mobile-action" disabled={busy||pending.has(row.device.id)} onClick={()=>setEditing(row.device.id)}>{t("Update service")}</button>}</td>
          <td data-label={t('Service status')}><b>{t(row.device.service?.resolvedAt&&row.status==='unrepaired'?finalStatus(row.device.status):statusLabels[row.status])}</b>{row.overdue&&<small style={{color:'#9a3412'}}>{t("Overdue")}</small>}</td>
          <td data-label={t(dateLabel)}>{formatDay(row.date)}</td><td data-label={t('Expected return')}>{row.device.service?.dueDate || t('Not recorded')}{row.days!==undefined&&<small>{relativeDay.format(row.days,'day')}</small>}</td>
          <td data-label={t('Condition')}>{t(row.device.condition.screen)} {t("screen")}<small>{row.device.condition.charger?t('Charger included'):t('Charger missing')} {t(row.device.condition.damage)}</small></td>
          <td data-label={t('Service note')}>{t(row.note || '—')}<ReceiptSummary receipt={row.device.service?.receipt}/></td><td data-label={t('Approval')}><span className={'approval-indicator '+(row.decision||'')}>{t(row.decision==='Historical'?'Historical record':row.decision||'—')}</span></td>
          <td className="desktop-service-action">{!historical&&canEdit&&<button disabled={busy||pending.has(row.device.id)} onClick={()=>setEditing(row.device.id)}>{t("Update service")}</button>}</td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length&&<div className="empty">{t("No matching service records")}</div>}
      {rows.length>size&&<div className="tablefoot"><button disabled={!visiblePage} onClick={()=>setPage(visiblePage-1)}>{t("Previous")}</button>
        {t("Page")} {visiblePage+1} {t("of")} {last+1}<button disabled={visiblePage>=last} onClick={()=>setPage(visiblePage+1)}>{t("Next")}</button></div>}
    </div>
  </section>;
}
