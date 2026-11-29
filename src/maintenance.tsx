import {currentCondition,serviceOrigin} from './engine';
import {t,workspaceLocale} from './i18n';
import React, {useState} from 'react';
import {Condition, Device, Event, State, isMaintenanceOverdue} from './engine';
import {itemStatus} from './requests';
import ReportExport from './report-export';

type Props = {
  state: State;
  canEdit: boolean;
  busy: boolean;
  submit: (command: any) => Promise<boolean>;
  viewDevice: (id: string) => void;
};

const statusLabels = {
  open: 'In service',
  unrepaired: 'Still faulty',
  repaired: 'Repaired and received',
};

export function isServiceReturn(event: Event) {
  return event.before?.status === 'maintenance' && ['warehouse','assigned'].includes(event.after.status)
    && (event.phase === 'approved' || (!event.phase && event.action === 'Receive from maintenance'));
}

export function sortedActiveRepairs(devices: Device[], today?: string) {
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
  const [dueDate,setDueDate] = useState(device.service?.dueDate || '');
  const [serial,setSerial] = useState(device.serial);
  const [condition,setCondition] = useState<Condition>(currentCondition(device.condition));
  const [note,setNote] = useState('');

  async function onSubmit(event:React.FormEvent) {
    event.preventDefault();
    const command = {
      type:'action', ids:[device.id], action, condition, note:note.trim(),
      ...(action==='repair' ? {warehouse, serial:serial.trim()} : dueDate ? {dueDate} : {}),
    };
    if(await submit(command)) cancel();
  }

  return <section className="panel"><div className="sectionhead"><h2>{t("Service update ·")} {device.tid}</h2></div>
    <form onSubmit={onSubmit} style={{padding:'0 20px 20px'}}>
      <div className="formgrid">
        <label>{t("Service action")}<select value={action} onChange={e=>setAction(e.target.value as FollowUpAction)}>
          <option value="repair">{t("Receive repaired device")}</option>
          <option value="repairFailed">{t("Repair declined / still faulty")}</option>
          <option value="inspect">{t("Update follow-up date")}</option>
        </select></label>
        {action==='repair' ? <>
          {needsWarehouse&&<label>{t("Receiving warehouse")}<select required value={warehouse} onChange={e=>setWarehouse(e.target.value)}>
            {warehouses.map(w=><option key={w} value={w}>{t(w)}</option>)}
          </select></label>}
          <label>{t("Returned serial")}<input required maxLength={150} value={serial} onChange={e=>setSerial(e.target.value)}/></label>
        </> : <label>{t("Expected return date")}<input type="date" required={action==='inspect'} value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>}
        <label>{t("Screen")}<select value={condition.screen} onChange={e=>setCondition({...condition,screen:e.target.value})}>
          {['Good','Broken'].map(s=><option key={s} value={s}>{t(s)}</option>)}
        </select></label>
        <label>{t("Charger")}<select value={condition.charger?'included':'missing'} onChange={e=>setCondition({...condition,charger:e.target.value==='included'})}>
          <option value="included">{t("Included")}</option><option value="missing">{t("Missing")}</option>
        </select></label>
        <label>{t("Other damage")}<input maxLength={1000} value={condition.damage} onChange={e=>setCondition({...condition,damage:e.target.value})}/></label>
        <label>{action==='repairFailed'?t('Reason repair could not be completed'):t('Service note / reference')}
          <input required maxLength={1500} value={note} onChange={e=>setNote(e.target.value)}/>
        </label>
      </div>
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
  const current = sortedActiveRepairs(state.devices);
  const history = state.events.filter(isServiceReturn);
  const rows = filter==='repaired' ? history.filter(e=>matches(e.after)&&(approval==='all'||e.phase===approval)).map(e=>({
    key:e.id, device:e.after, status:'repaired' as const, date:e.at, note:e.after.service?.note || e.note,
    decision:e.phase || 'Historical', overdue:false,
  })) : current.filter(d=>matches(d)&&(approval==='all'||latest.get(d.id)===approval)
      &&(filter==='active'||(filter==='overdue'?isMaintenanceOverdue(d):d.service?.status==='unrepaired')))
    .map(device=>({key:device.id,device,status:device.service?.status==='unrepaired'?'unrepaired' as const:'open' as const,
      date:device.service?.sentAt,note:device.service?.note,decision:latest.get(device.id),overdue:isMaintenanceOverdue(device)}));
  const size=50, last=Math.max(0,Math.ceil(rows.length/size)-1), visiblePage=Math.min(page,last);
  const editDevice=current.find(d=>d.id===editing);
  function reportRows() {
    const headers = ['TID', 'Serial', 'Model', 'Bank', 'Service status', 'Overdue',
      filter==='repaired'?'Received (UTC)':'Sent (UTC)', 'Expected return', 'Screen', 'Charger',
      'Other damage', 'Service note', 'Approval'];
    return [headers.map(t), ...rows.map(({device,status,overdue,date,note,decision})=>[
      device.tid, device.serial, device.model, t(device.bank), t(statusLabels[status]), t(overdue?'Yes':'No'),
      date, device.service?.dueDate, t(device.condition.screen), t(device.condition.charger?'Included':'Missing'),
      device.condition.damage, note, decision&&t(decision==='Historical'?'Historical record':decision),
    ])];
  }
  return <section>
    {editDevice&&canEdit&&!pending.has(editDevice.id)&&<FollowUp key={editDevice.id} device={editDevice} warehouses={state.warehouses} direct={!!state.roleWorkflow} needsWarehouse={!state.roleWorkflow||(!serviceOrigin(state,editDevice).rep&&!serviceOrigin(state,editDevice).warehouse)}
      busy={busy} submit={submit} cancel={()=>setEditing('')}/>}
    <div className="panel">
      <div className="sectionhead"><h2>{t("Maintenance register")}</h2>
        <ReportExport filename="arrab-maintenance.xlsx" title="Maintenance" count={rows.length} getRows={reportRows}/>
      </div>
      <div className="toolbar"><input aria-label={t("Search maintenance")} placeholder={t("Search TID, serial, model or bank")} value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/>
      </div><div className="filter-strip">      <div className="toolbar" role="group" aria-label={t("Maintenance view")}>
        {[
          ['active','In maintenance',current.length],
          ['overdue','Overdue',current.filter(d=>isMaintenanceOverdue(d)).length],
          ['unrepaired','Still faulty',current.filter(d=>d.service?.status==='unrepaired').length],
          ['repaired','Repair returns',history.length],
        ].map(([id,title,count])=><button key={id} className={filter===id?'primary':''} aria-pressed={filter===id}
          onClick={()=>{setFilter(String(id));setEditing('');setPage(0)}}>{t(String(title))} ({count})</button>)}
      </div>
      <div className="toolbar">        <select aria-label={t("Maintenance approval status")} value={approval} onChange={e=>{setApproval(e.target.value);setPage(0)}}>
          <option value="all">{t("All approval statuses")}</option>{['pending','approved','rejected'].map(s=><option key={s} value={s}>{t(s)}</option>)}
        </select>
      </div>
      </div><div className="tablewrap"><table><thead><tr><th>{t("Terminal / serial")}</th><th>{t("Service status")}</th>
        <th>{filter==='repaired'?t('Received'):t('Sent')}</th><th>{t("Expected return")}</th><th>{t("Condition")}</th><th>{t("Service note")}</th><th>{t("Approval")}</th><th/></tr></thead>
        <tbody>{rows.slice(visiblePage*size,(visiblePage+1)*size).map(row=><tr key={row.key}>
          <td><button className="textbutton mono" onClick={()=>viewDevice(row.device.id)}>{row.device.tid}</button><small>{row.device.serial}</small></td>
          <td><b>{t(statusLabels[row.status])}</b>{row.overdue&&<small style={{color:'#9a3412'}}>{t("Overdue")}</small>}</td>
          <td>{formatDay(row.date)}</td><td>{row.device.service?.dueDate || t('Not recorded')}</td>
          <td>{t(row.device.condition.screen)} {t("screen")}<small>{row.device.condition.charger?t('Charger included'):t('Charger missing')} {row.device.condition.damage}</small></td>
          <td>{row.note || '—'}</td><td><span className={'approval-indicator '+(row.decision||'')}>{row.decision||'—'}</span></td>
          <td>{filter!=='repaired'&&canEdit&&<button disabled={busy||pending.has(row.device.id)} onClick={()=>setEditing(row.device.id)}>{t("Update service")}</button>}</td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length&&<div className="empty">{t("No matching service records")}</div>}
      {rows.length>size&&<div className="tablefoot"><button disabled={!visiblePage} onClick={()=>setPage(visiblePage-1)}>{t("Previous")}</button>
        {t("Page")} {visiblePage+1} {t("of")} {last+1}<button disabled={visiblePage>=last} onClick={()=>setPage(visiblePage+1)}>{t("Next")}</button></div>}
    </div>
  </section>;
}
