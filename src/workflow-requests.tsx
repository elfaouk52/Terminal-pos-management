import {isAssignable} from './organization';
import ScrollableTable from './scrollable-table';
import {approvalHash} from './workspace-routes';
import {IncidentSummary} from './incident-fields';
import {actorDisplay,ActorLabel} from './actor-display';
import {roleTitle} from './account-permissions';
import {useEffect, useId, useRef, useState} from 'react';
import {ArrowLeft, Bell, Check, ChevronRight, ScanBarcode, X} from 'lucide-react';
import {t, translateMessage, workspaceLocale} from './i18n';
import {actions, type CustodyRequest, type Device, type Identity, type State} from './engine';
import HeaderDropdown from './header-dropdown';
import {addScans} from './scanner';
import RequestPanel, {itemStatus, requestKind} from './requests';
import {
  movementReviewers, visibleNotices, batchTotals, isBankReceipt, isBankRequest, isBankReturn, matchAllocationScans,
  mayWithdraw, mayCheckAllocation, mayDecideMovement, mayPrepareAllocation, mayReviewAllocation, requestCode, serialKey,
  type NoticeKind,
} from './workflow-rules';

const date = (value: string) => new Intl.DateTimeFormat(workspaceLocale(), {
  timeZone: 'Asia/Riyadh', dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(value));

const stages = {
  financeCheck:'Awaiting second Finance approval', requested: 'Awaiting Finance approval', preparing: 'Awaiting Finance scan',
  operations: 'Awaiting Operations scan', revision: 'Returned to Finance for review',
  withdrawn:'withdrawn', completed: 'Allocation completed', rejected: 'Allocation request declined',
};

export function requestProgress(request:CustodyRequest,state:State){
  if(request.allocation)return t(stages[request.allocation.stage]);
  return request.status==='pending'&&state.roleWorkflow?reviewerLabel(request,state):t(request.status);
}

export function requestTitle(request: CustodyRequest) {
  if(request.allocation) return t('Device allocation request');
  if(isBankReceipt(request)) return t('Bank intake');
  if(isBankReturn(request)) return t('Return to bank');
  const action=actions[request.command.action];
  return request.command.type==='intake'&&action?t('Bank intake')+' · '+t(action):t(action||'Other');
}

export function reviewerLabel(request:CustodyRequest,state:State){
  return t('Awaiting approval from')+' '+movementReviewers(request,state).map(role=>t(roleTitle(role))).join(' '+t('or')+' ');
}

function Totals({devices}: {devices: Device[]}) {
  const totals = batchTotals(devices);
  return <>
    <p className="batch-total"><strong>{t('Devices')} {totals.devices}</strong><strong>{t('Chargers')} {totals.chargers}</strong></p>
    {totals.groups.length>0&&<ScrollableTable label="Bank"><table>
      <thead><tr>{['Bank','Model','Devices','Chargers'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
      <tbody>{totals.groups.map(group=><tr key={JSON.stringify([group.bank,group.model])}>
        <td>{t(group.bank)}</td><td>{group.model}</td><td>{group.devices}</td><td>{group.chargers}</td>
      </tr>)}</tbody>
    </table></ScrollableTable>}
  </>;
}

type Save = (command: any) => Promise<boolean>;

export function AllocationRequestDialog({state,busy,save,error,onDismiss}: {
  state:State; busy:boolean; save:Save; error:string; onDismiss:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const titleId=useId();
  const [rep,setRep]=useState('');
  const [region,setRegion]=useState('');
  const [supervisor,setSupervisor]=useState('');
  const [bank,setBank]=useState('');
  const [count,setCount]=useState('1');
  const [note,setNote]=useState('');

  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    return ()=>element.close();
  },[]);

  return <dialog ref={dialog} className="modal allocation-dialog" aria-labelledby={titleId}
    onCancel={event=>{event.preventDefault();if(!busy)onDismiss();}}>
    <div className="modalhead">
      <h2 id={titleId}>{t('Request devices for a representative')}</h2>
      <button type="button" className="iconbtn" aria-label={t('Close dialog')} disabled={busy} onClick={onDismiss}><X size={20}/></button>
    </div>
    <form onSubmit={event=>{
      event.preventDefault();
      if(!busy)void save({type:'requestAllocation',rep,bank,count:Number(count),note});
    }}>
      {error&&<p className="error" role="alert">{translateMessage(error)}</p>}
      <div className="formgrid">
        <label>{t('Bank')}<select autoFocus required value={bank} onChange={e=>setBank(e.target.value)}><option value="">{t('Select…')}</option>{state.banks.map(b=><option value={b} key={b}>{t(b)}</option>)}</select></label>
        <label>{t('Requested quantity')}<input type="number" required min="1" max="200" step="1" value={count} onChange={e=>setCount(e.target.value)}/></label>
      </div>
      <div className="formgrid">
        <label>{t('Region')}<select value={region} onChange={e=>{setRegion(e.target.value);setSupervisor('');setRep('')}}>
          <option value="">{t('All')}</option>{state.regions.map(r=><option key={r} value={r}>{t(r)}</option>)}
        </select></label>
        <label>{t('Supervisor')}<select value={supervisor} onChange={e=>{setSupervisor(e.target.value);setRep('')}}>
          <option value="">{t('All')}</option>{state.supervisors?.filter(p=>p.active!==false&&(!region||p.region===region)).map(p=><option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}
        </select></label>
      </div>
      <label>{t('Representative')}<select required value={rep} onChange={e=>setRep(e.target.value)}>
        <option value="">{t('Select…')}</option>{state.reps.filter(p=>isAssignable(state,p)&&(!region||region===p.region)&&(!supervisor||supervisor===p.supervisorId)).map(person=><option value={person.id} key={person.id}>{t(person.name)} · {person.code}</option>)}
      </select></label>
      <label>{t('Note')}<input value={note} maxLength={1500} onChange={e=>setNote(e.target.value)}/></label>
      <div className="modalfoot">
        <button type="button" disabled={busy} onClick={onDismiss}>{t('Cancel')}</button>
        <button type="submit" className="primary" disabled={busy}>{t(busy?'Saving…':'Submit allocation request')}</button>
      </div>
    </form>
  </dialog>;
}

function OperationsScan({request,busy,save}: {request:CustodyRequest;busy:boolean;save:Save}) {
  const [scans,setScans]=useState<string[]>([]);
  const [excluded,setExcluded]=useState<string[]>([]);
  const [input,setInput]=useState('');
  const [note,setNote]=useState('');
  const [error,setError]=useState('');
  const [skipVerification,setSkipVerification]=useState(false);
  const id=useId();
  const {unexpected,missing,verified}=matchAllocationScans(request,scans,excluded);
  const scanned=new Set(scans.map(serialKey));
  const leftOut=new Set(excluded.map(serialKey));
  const unmatched=new Set(unexpected);
  function capture(value:string){
    try{
      setScans(addScans(scans.map(serial=>({serial,tid:'',model:''})),value).map(row=>row.serial));
      setInput('');setError('');
    }catch(error){setError(translateMessage(error.message));}
  }
  function toggle(serial:string){
    const key=serialKey(serial);
    setExcluded(prev=>leftOut.has(key)?prev.filter(value=>serialKey(value)!==key):[...prev,serial]);
    setScans(prev=>prev.filter(value=>serialKey(value)!==key));
  }
  return <section className="operations-scan">
    <h3>{t('Operations serial review')}</h3>
    <label htmlFor={id}>{t('Serial numbers')}</label>
    <div className="batch-input">
      <input id={id} autoComplete="off" disabled={busy} value={input} placeholder={t('Scan or type a serial, then Enter')} onChange={e=>setInput(e.target.value)}
        onPaste={e=>e.preventDefault()}
        onKeyDown={e=>{if(e.key==='Enter'||(e.key==='Tab'&&input.trim())){e.preventDefault();capture(input);}}}/>
      <button type="button" disabled={busy||!input.trim()} onClick={()=>capture(input)}><ScanBarcode size={16}/>{t('Add scans')}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    <p role="status">{t('Matched serials')} {verified.length} · {t('Remaining serials')} {missing.length} · {t('Excluded serials')} {excluded.length}</p>
    {unexpected.length>0&&<ul className="batch-scan-list">{scans.filter(serial=>unmatched.has(serialKey(serial))).map(serial=>
      <li className="approval rejected" key={serial}><b dir="ltr">{serial}</b> {t('Serial outside this request')}
        <button disabled={busy} onClick={()=>setScans(old=>old.filter(value=>value!==serial))}>{t('Remove')}</button></li>)}</ul>}
    <ScrollableTable label="Serial"><table>
      <thead><tr>{['Serial','TID','Model','Status','Action'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
      <tbody>{request.changes.map(({after})=>{
        const key=serialKey(after.serial), removed=leftOut.has(key), matched=scanned.has(key)&&!removed;
        return <tr className={'approval-row '+(matched?'approved':removed?'rejected':'pending')} key={after.id}>
          <td dir="ltr">{after.serial}</td><td dir="ltr">{after.tid}</td><td>{after.model}</td>
          <td>{t(matched?'Serial matched':removed?'Excluded from allocation':'Awaiting serial scan')}</td>
          <td>{!request.allocation?.bank&&<button disabled={busy} onClick={()=>toggle(after.serial)}>{t(removed?'Include serial again':'Exclude serial')}</button>}</td>
        </tr>;
      })}</tbody>
    </table></ScrollableTable>
    <label><input type="checkbox" checked={skipVerification} onChange={e=>setSkipVerification(e.target.checked)}/> {t('I accept this allocation without scanning all serials')}</label>
    <label>{t(skipVerification?'Reason for skipping serial verification':'Review note (required for rejection or exclusion)')}<textarea maxLength={1500} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <div className="batch-actions">
      <button className="primary" disabled={busy||(skipVerification?(!note.trim()||!!excluded.length):(!verified.length||!!input.trim()||!!missing.length||!!unexpected.length||!!excluded.length&&!note.trim()))}
        onClick={()=>void save({type:'confirmAllocation',requestId:request.id,scans,excluded,skipVerification,reason:note})}>{t(skipVerification?'Approve without serial verification':'Approve verified allocation')} ({skipVerification?request.changes.length:verified.length})</button>
      <button className="danger-outline" disabled={busy||!note.trim()} onClick={()=>void save({type:'returnAllocation',requestId:request.id,reason:note})}>{t('Reject batch and return to Finance')}</button>
    </div>
  </section>;
}

function AllocationSteps({allocation}:{allocation:NonNullable<CustodyRequest['allocation']>}){
  const {stage,history}=allocation;
  const steps=[
    {id:'requested',label:'Operations request'},
    {id:'preparing',label:'Finance allocation scan'},
    ...(stage==='financeCheck'||history.some(entry=>entry.stage==='financeCheck')?[{id:'financeCheck',label:'Finance peer review'}]:[]),
    {id:'operations',label:'Operations verification'},
    {id:'completed',label:'Custody recorded'},
  ];
  const rejected=stage==='rejected';
  const previous=history.filter(entry=>entry.stage!=='rejected').at(-1)?.stage;
  const current=rejected?(previous||'requested'):stage;
  const active=steps.findIndex(step=>step.id===(current==='revision'?'preparing':current));
  return <ol className="allocation-steps" aria-label={t('Allocation progress')}>{steps.map((step,i)=>{
    const done=i<active||(stage==='completed'&&i===active);
    return <li key={step.id} aria-current={i===active?'step':undefined}
      className={done?'done':i===active?(rejected?'declined':'current'):undefined}>
      <span aria-hidden="true">{done?<Check size={13}/>:i+1}</span>{t(step.label)}
    </li>;
  })}</ol>;
}

function RequestDetail({request,state,identity,busy,save,prepare,viewDevice,location,onBack}: {
  request:CustodyRequest;state:State;identity:Identity|null;busy:boolean;save:Save;
  prepare:(id:string)=>void;viewDevice:(id:string)=>void;location:(device:Device)=>string;onBack:()=>void;
}) {
  const [reason,setReason]=useState('');
  const panel=useRef<HTMLElement>(null);
  useEffect(()=>{
    const top=panel.current?.getBoundingClientRect().top;
    if(top!==undefined&&(top<0||top>window.innerHeight*.7))panel.current?.scrollIntoView({block:'start'});
  },[request.id]);
  const a=request.allocation;
  const bank=isBankRequest(request);
  const wholeBatch=request.flow==='bank';
  const bankDecision=wholeBatch&&mayDecideMovement(request,identity,state);
  const staged=!!a||wholeBatch;
  const representative=a?.destination??state.reps.find(person=>person.id===a?.rep);
  const showOps=mayReviewAllocation(request,identity);
  const decisionReason=request.decision?.reason;
  async function prepareRequest(){
    if(a?.stage==='requested'&&!await save({type:'openAllocation',requestId:request.id}))return;
    prepare(request.id);
  }
  return <section ref={panel} className="panel request-details">
    <div className="sectionhead">
      <div><button onClick={onBack}><ArrowLeft size={16}/>{t('Back to requests')}</button>
        <h2>{requestTitle(request)} <b dir="ltr">{requestCode(request)}</b></h2></div>
      <span className={'badge approval '+request.status}>{t(a?stages[a.stage]:request.status)}</span>
    </div>
    <div className="request-details-body">
      <dl className="request-facts">
        <div><dt>{t('Requested by')}</dt><dd><ActorLabel record={request}/></dd></div>
        <div><dt>{t('Account code')}</dt><dd><bdi className="mono">{request.actorCode||'—'}</bdi></dd></div>
        <div><dt>{t('Date')}</dt><dd><time dateTime={request.at}>{date(request.at)}</time></dd></div>
        {a&&<>
          {a?.destination&&<div><dt>{t('Supervisor')}</dt><dd>{a.destination.supervisorName||'—'} · {t(a.destination.region)}</dd></div>}
          <div><dt>{t('Representative')}</dt><dd>{representative?t(representative.name):'—'}</dd></div>
          <div><dt>{t('Bank')}</dt><dd>{a.bank?t(a.bank):'—'}</dd></div>
          <div><dt>{t('Requested quantity')}</dt><dd>{a.count}</dd></div>
        </>}
      </dl>
      {state.roleWorkflow&&!a&&request.status==='pending'&&<p>{request.actorId===identity?.id&&<>{t('You submitted this request.')} </>}{reviewerLabel(request,state)}</p>}
      {a&&a.stage!=='withdrawn'&&<AllocationSteps allocation={a}/>}
      {state.roleWorkflow&&mayWithdraw(request,identity)&&<details>
        <summary>{t('Withdraw request')}</summary>
        <form onSubmit={e=>{
          e.preventDefault();
          const reason=String(new FormData(e.currentTarget).get('reason')||'').trim();
          if(reason&&!busy)void save({type:'withdrawRequest',requestId:request.id,reason});
        }}>
          <p>{t('Withdrawal releases reservations without changing custody.')}</p>
          <label>{t('Enter a withdrawal reason')}<textarea name="reason" required maxLength={1500}/></label>
          <button className="danger-outline" disabled={busy}>{t('Confirm withdrawal')}</button>
        </form>
      </details>}
      <IncidentSummary value={request.command.evidence}/>
      {request.command.note&&<p>{t(request.command.note)}</p>}
      {request.decision&&<p>{t('Decision by')} <ActorLabel record={request.decision}/> · {t('Account code')}: <bdi>{request.decision.actorCode||'—'}</bdi> · <bdi>{date(request.decision.at)}</bdi>{decisionReason&&<> · {t(decisionReason)}</>}</p>}
      {isBankReceipt(request)&&<p>{t('Bank receipt date')} · {request.command.receivedOn||t('Not recorded')}{request.command.bankReference&&<> · {t('Bank document reference')} · <bdi>{request.command.bankReference}</bdi></>}</p>}
      {a&&!request.changes.length?request.status!=='pending'?null:<p className="allocation-note">{t('Serials appear after Finance scans the requested devices.')}</p>:
        <Totals devices={request.changes.map(change=>change.after)}/>}
      {staged&&request.changes.length>0&&<ScrollableTable label="Request code"><table>
        <thead><tr>{['TID','Serial','Bank','Model','Charger','Screen','Note','Request status'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
        <tbody>{request.changes.map(change=>{
          const device=change.after, status=itemStatus(request,change);
          return <tr key={device.id} className={'approval-row '+status}>
            <td><button className="textbutton mono" onClick={()=>viewDevice(device.id)}>{device.tid}</button></td>
            <td dir="ltr">{device.serial}</td><td>{t(device.bank)}</td><td>{device.model}</td>
            <td>{t(device.condition.charger?'Included':'Missing')}</td><td>{t(device.condition.screen)}</td>
            <td>{device.condition.damage||'—'}</td><td>{t(status)}</td>
          </tr>;
        })}</tbody>
      </table></ScrollableTable>}
      {bank&&isBankReceipt(request)&&request.status==='rejected'&&<p>{t('Bank intake rejected and filed in Trash')}</p>}
      {(!staged)&&<RequestPanel requests={[request]} state={state} filter="all" identity={identity} busy={busy} location={location} decide={save} viewDevice={viewDevice}/>}
      {bankDecision&&<div>
        <label>{t('Decision note (required for rejection)')}<textarea maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <div className="batch-actions">
          <button disabled={busy} className="primary" onClick={()=>void save({type:'approve',requestId:request.id,reason})}>{t('Approve bank batch')}</button>
          <button className="danger-outline" disabled={busy||!reason.trim()} onClick={()=>void save({type:'reject',requestId:request.id,reason})}>{t('Reject bank batch')}</button>
        </div>
      </div>}
      {mayPrepareAllocation(request,identity)&&<>
        {a&&<label>{t('Decision note (required for rejection)')}<textarea maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
        <div className="batch-actions">
          <button disabled={busy} className="primary" onClick={()=>void prepareRequest()}>{t(a?.stage==='requested'?'Approve and open allocation':'Open allocation scan')}</button>
          {a&&<button className="danger-outline" disabled={busy||!reason.trim()} onClick={()=>void save({type:'rejectAllocationRequest',requestId:request.id,reason})}>{t('Reject')}</button>}
        </div>
      </>}
       {mayCheckAllocation(request,identity)&&<div className="batch-actions">
        <label>{t('Decision note (required for rejection)')}<input value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <button className="primary" disabled={busy} onClick={()=>save({type:'checkAllocation',requestId:request.id})}>{t('Approve')}</button>
        <button className="danger-outline" disabled={busy||!reason.trim()} onClick={()=>save({type:'declinePreparedAllocation',requestId:request.id,reason})}>{t('Reject')}</button>
      </div>}
      {showOps&&<OperationsScan key={request.id+'/'+a?.history.length} request={request} busy={busy} save={save}/>}
      {a&&<details><summary>{t('Request history')}</summary><ul>{a.history.map((entry,index)=>
        <li key={index}>{t(stages[entry.stage])} · <ActorLabel record={entry}/> · {t('Account code')}: <bdi>{entry.actorCode||'—'}</bdi> · <bdi>{date(entry.at)}</bdi>{entry.reason&&<> · {t(entry.reason)}</>}</li>)}</ul></details>}
    </div>
  </section>;
}

const kinds=[['all','All types'],['aged','Requests older than 24 hours'],['intake','Bank intake'],['terminate','Return to bank'],['assign','Device allocation request'],
  ['maintenance','Maintenance'],['warehouse','Warehouse return'],['update','Device update'],['other','Other']];

export default function WorkflowRequests({state,identity,requests,filter,statusControl,initialKind='all',open,select,linkable=false,clearFilters,busy,save,prepare,viewDevice,location}: {
  state:State;identity:Identity|null;requests:CustodyRequest[];filter:string;statusControl?:React.ReactNode;initialKind?:string;linkable?:boolean;clearFilters?:()=>void;open:string;select:(id:string)=>void;busy:boolean;
  save:Save;prepare:(id:string)=>void;viewDevice:(id:string)=>void;location:(device:Device)=>string;
}) {
  const [kind,setKind]=useState(initialKind);
  const [query,setQuery]=useState('');
  const selected=open&&state.requests?.find(request=>request.id===open||request.code===open);
  const rows=requests.filter(request=>(filter==='all'||request.status===filter||request.changes.some(change=>itemStatus(request,change)===filter))
    &&(kind==='all'||requestKind(request.command)===kind||kind==='aged'&&request.status==='pending'&&Date.parse(request.at)<Date.now()-86400000)
    &&[requestCode(request),...Object.values(actorDisplay(request))].some(value=>value.toLowerCase().includes(query.trim().toLowerCase())));
  function clear(){
    setQuery('');setKind('all');clearFilters?.();
  }
  const hasFilters=!!query.trim()||kind!=='all'||filter!=='all'||requests.length!==(state.requests?.length||0);
  if(open&&!selected)return <div className="empty"><p role="status">{t('This request is unavailable in this workspace.')}</p>
    <button onClick={()=>select('')}>{t('Back to requests')}</button></div>;
  if(selected)return <RequestDetail key={selected.id+'/'+(identity?.id||'')} request={selected} state={state} identity={identity} busy={busy}
    save={save} prepare={prepare} viewDevice={viewDevice} location={location} onBack={()=>select('')}/>;
  return <>
    <div className="toolbar request-search">
      <input type="search" aria-label={t('Search request code or requester')} placeholder={t('Search request code or requester')} value={query} onChange={e=>setQuery(e.target.value)}/>
    </div><div className="toolbar">
      {statusControl}<select aria-label={t('Request type')} value={kind} onChange={e=>setKind(e.target.value)}>{kinds.map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select>
      {hasFilters&&!!state.requests?.length&&<button onClick={clear}>{t('Clear filters')}</button>}
      <span className="results-count" role="status">{t('Matching requests')} · {rows.length}</span>
    </div>
    <ScrollableTable label="Manager approvals" mobileCards><table>
      <thead><tr>{['Request code','Request type','Devices','Chargers','Requested by','Request status','Date'].map(label=><th scope="col" key={label}>{t(label)}</th>)}</tr></thead>
      <tbody>{rows.map(request=>{
        const totals=batchTotals(request.changes.map(change=>change.after));
        return <tr key={request.id} className={'approval-row '+request.status}>
          <td data-label={t('Request code')}>{linkable?<a className="textbutton mono" href={'/'+approvalHash(request.code||request.id)} onClick={event=>{
            if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
            event.preventDefault();select(request.id);
          }}><b dir="ltr">{requestCode(request)}</b><ChevronRight size={16}/></a>:
            <button className="textbutton mono" onClick={()=>select(request.id)}><b dir="ltr">{requestCode(request)}</b><ChevronRight size={16}/></button>}</td>
          <td data-label={t('Request type')}>{requestTitle(request)}</td>
          <td data-label={t('Devices')}>{request.allocation?.count??totals.devices}</td><td data-label={t('Chargers')}>{totals.chargers}</td>
          <td data-label={t('Requested by')}><ActorLabel record={request}/><small>{t('Account code')}: <bdi>{request.actorCode||'—'}</bdi></small></td>
          <td data-label={t('Request status')}><span className={'approval-indicator '+request.status}>{t(request.allocation?stages[request.allocation.stage]:request.status)}</span></td>
          <td data-label={t('Date')}><time dateTime={request.at}>{date(request.at)}</time></td>
        </tr>;
      })}</tbody>
    </table></ScrollableTable>
    {!rows.length&&<div className="empty">{t(state.requests?.length?'No requests match these filters.':'No requests have been recorded yet.')}</div>}
  </>;
}

const labels:Record<NoticeKind,string>={
  bankReview:'Bank batch awaiting Finance approval',bankReceived:'New bank batch received for information',
  bankReturned:'Bank return completed for information',financeReview:'Movement awaiting Finance approval',
  allocationReview:'Allocation request awaiting Finance approval',allocationPreparing:'Finance approved allocation preparation',
  allocationDeclined:'Finance declined the allocation request',allocationReady:'Allocation ready for Operations review',
  allocationRevision:'Operations returned the allocation for review',allocationApproved:'Operations approved the allocation',
  withdrawn:'withdrawn',movementReview:'Movement awaiting Finance approval',movementApproved:'Movement approved',movementRejected:'Movement rejected',
};

export function Notifications({state,identity,unread,onOpen,onRead,busy,legacyRequests,seenLegacy=[]}: {
  state:State;identity:Identity|null;unread:number;onOpen:()=>Promise<void>;
  onRead:(noticeId:string,requestId:string)=>Promise<void>;busy:boolean;
  legacyRequests?:CustodyRequest[];seenLegacy?:string[];
}) {
  const requests=new Map((state.requests||[]).map(request=>[request.id,request]));
  const entries=legacyRequests?legacyRequests.map(request=>({
    id:request.id,noticeId:'',at:request.at,request,kind:undefined,reason:'',deviceCount:undefined,unread:!seenLegacy.includes(request.id),
  })):(identity?visibleNotices(state,identity):[]).map(notice=>({
    id:notice.id,noticeId:notice.id,at:notice.at,request:requests.get(notice.requestId),kind:notice.kind,reason:notice.reason,deviceCount:notice.deviceCount,
    unread:!notice.readBy?.includes(identity?.id),
  }));
  entries.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));

  return <HeaderDropdown label={t('Notifications')+' ('+unread+')'} icon={<Bell size={19}/>} badge={unread}
    onOpen={()=>void onOpen()}>
    {close=><section className="notification-popover" aria-label={t('Latest requests')}>
      <h3>{t('Latest requests')}</h3>
      {!entries.length&&<p>{t('No notifications')}</p>}
      {entries.map(entry=>{
        const request=entry.request;
        const count=entry.deviceCount??request?.allocation?.count??request?.changes.length;
        const totals=['bankReceived','bankReturned'].includes(entry.kind)?batchTotals(request?.changes.map(change=>change.after)||[]):null;
        return <button type="button" disabled={busy||!request} key={entry.id}
          className={'notification-row'+(entry.unread?' unread':'')}
          onClick={()=>{close();void onRead(entry.noticeId,request.id);}}>
          <span className="notification-row-heading">
            <strong>{request?.allocation?t('Allocation to representative'):request?requestTitle(request):t('Request')}</strong>
            {count!==undefined&&<span className="notification-count">{t('Devices')} <b>{count}</b></span>}
          </span>
          <span>{request&&['bankReview','financeReview','movementReview'].includes(entry.kind)?(request.status==='pending'?reviewerLabel(request,state):t(request.status)):entry.kind?t(labels[entry.kind]):t('Pending approval')}</span>
          {(entry.reason||entry.kind==='allocationDeclined'&&request?.decision?.reason)&&<small>{t('Decision reason')} · {entry.reason||request.decision.reason}</small>}
          <small>{request&&<b dir="ltr">{requestCode(request)}</b>} <time dateTime={entry.at}>{date(entry.at)}</time></small>
          {entry.kind==='bankReceived'&&request?.command.receivedOn&&<small>{t('Bank receipt date')} · <bdi>{request.command.receivedOn}</bdi></small>}
          {totals&&<small>{t('Chargers')} {totals.chargers} · {totals.groups.map(row=>t(row.bank)+' · '+row.model+' × '+row.devices).join('، ')}</small>}
        </button>;
      })}
    </section>}
  </HeaderDropdown>;
}

export function RejectedBankIntakes({requests,open}: {requests:CustodyRequest[];open:(id:string)=>void}) {
  const rejected=requests.filter(request=>(isBankReceipt(request)||request.command.action==='assign'&&['FinanceLead','FinanceOfficer'].includes(request.role)||request.allocation?.stage==='rejected')&&request.changes.some(change=>itemStatus(request,change)==='rejected'));
  if(!rejected.length)return null;
  return <section className="panel"><div className="sectionhead"><h2>{t('Deleted actions')}</h2></div>
    <ScrollableTable label="Deleted actions"><table>
      <thead><tr>{['Request code','Bank','TID','Serial','Model','Decision reason'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
      <tbody>{rejected.flatMap(request=>request.changes.filter(change=>itemStatus(request,change)==='rejected').map(change=>
        <tr key={request.id+'-'+change.after.id} className="approval-row rejected">
          <td><button className="textbutton mono" onClick={()=>open(request.id)}>{requestCode(request)}</button></td>
          <td>{t(change.after.bank)}</td><td>{change.after.tid}</td><td>{change.after.serial}</td><td>{change.after.model}</td><td>{(change.decision??request.decision)?.reason}</td>
        </tr>))}</tbody>
    </table></ScrollableTable>
  </section>;
}
