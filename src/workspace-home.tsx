import CustodyAging from './custody-aging';
import React from 'react';
import {ArrowDownToLine, ArrowDownUp, ArrowLeftRight, ArrowUpRight, Boxes, ClipboardCheck, TabletSmartphone, History, Warehouse, Wrench} from 'lucide-react';
import {t, workspaceLocale} from './i18n';
import type {CustodyRequest, Device, Event, State} from './engine';
import {movementAnalysis, movementType, type InventoryFilter, type InventoryIndex, type InventoryStatus} from './inventory-model';
import {movementTitle, statusTitle} from './inventory-controls';
import {requestCode} from './workflow-rules';
import {requestKind} from './requests';

export const custodyColors: Record<InventoryStatus,string> = {
  warehouse:'#396dc1', assigned:'#0c8173', maintenance:'#c58b08', terminated:'#74837c', stopped:'#c3433a', other:'#635a71',
};

const custodyStages=['warehouse','assigned','maintenance','terminated','stopped','other'] as const;
const kindTitle: Record<string,string> = {
  intake:'Bank intake', assign:'Assign to representative', terminate:'Return to bank',
  warehouse:'Warehouse return', maintenance:'Maintenance', update:'Device update', other:'Other',
};

export type StockFocus = Pick<InventoryFilter,'scope'|'status'|'flag'|'query'>;

type OverviewProps = {
  state: State;
  index: InventoryIndex;
  stock: ReturnType<typeof import('./inventory-model').stockSummary>;
  queue: CustodyRequest[];
  pending: CustodyRequest[];
  canReceive: boolean;
  canView?: (page:string)=>boolean;
  canReturnBank?: boolean;
  location: (device:Device)=>string;
  receive: ()=>void;
  assign: ()=>void;
  maintenance: ()=>void;
  reports: ()=>void;
  allRequests: (mine:boolean,kind?:string)=>void;
  openRequest: (id:string)=>void;
  openDevice: (id:string)=>void;
  register: ()=>void;
  inventory: (filter:StockFocus,action?:string)=>void;
};

function date(at:string) {
  return new Date(at).toLocaleString(workspaceLocale(),{
    timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short',
  });
}

export default function WorkspaceHome({
  state,index,stock,queue,pending,canReceive,canView=()=>true,canReturnBank=canReceive,location,receive,assign,maintenance,reports,allRequests,
  openRequest,openDevice,register,inventory,
}:OverviewProps) {
  const [search,setSearch]=React.useState('');
  const number=(value:number)=>value.toLocaleString(workspaceLocale());
  const canInventory=canView('Terminals')||canView('Assign');
  const recent=movementAnalysis(state.events).slice(0,6);
  const requests=[...(queue.length?queue:pending)].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,5);
  const trackedCount=custodyStages.reduce((sum,status)=>sum+stock.status[status],0);
  let share=0;
  const segments=custodyStages.filter(status=>stock.status[status]>0).map(status=>{
    const start=share;
    share+=100*stock.status[status]/trackedCount;
    return custodyColors[status]+' '+start+'% '+share+'%';
  });
  const cards=[
    {title:'Total devices',count:trackedCount,icon:TabletSmartphone,tone:'green',action:()=>inventory({}),allowed:canInventory},
    {title:'In warehouse',count:stock.status.warehouse,icon:Warehouse,tone:'blue',action:()=>inventory({status:'warehouse'}),allowed:canInventory},
    {title:'With representatives',count:stock.status.assigned,icon:Boxes,tone:'green',allowed:canInventory,action:()=>inventory({status:'assigned'})},
    {title:'Under maintenance',count:stock.status.maintenance,icon:Wrench,tone:'amber',allowed:canView('Maintenance'),action:maintenance},
    {title:'Pending requests',count:pending.length,icon:ClipboardCheck,tone:'rose',allowed:canView('Approvals'),action:()=>allRequests(false)},
  ];
  const flow=[
    ...(canReceive?[{label:'Receive devices',icon:ArrowDownToLine,action:receive}]:[]),
    {label:'Assign devices',icon:Boxes,action:assign},
    {label:'Warehouse return',icon:ArrowDownUp,action:()=>inventory({status:'assigned'},'warehouse')},
    {label:'Maintenance',icon:Wrench,action:maintenance},
    ...(canReturnBank?[{label:'Return to bank',icon:ArrowLeftRight,action:()=>inventory({flag:'bankEligible'},'terminate')}]:[]),
  ].filter(item=>item.label==='Maintenance'?canView('Maintenance'):item.label==='Receive devices'||canView('Assign'));
  return <div className="operations-home">
    {canInventory&&<form className="overview-search" role="search" onSubmit={event=>{event.preventDefault();inventory({query:search.trim()});}}>
      <input type="search" aria-label={t('Search terminals')} placeholder={t('Search TID, serial or representative…')} value={search} onChange={e=>setSearch(e.target.value)}/>
      <button>{t('Search')}</button>
    </form>}
    <section className="operations-kpis" aria-label={t('Inventory indicators')}>
      {cards.map(card=><button className="panel operations-kpi" key={card.title} disabled={!card.allowed} onClick={card.action}>
        <span className={'operations-icon '+card.tone}><card.icon size={20}/></span>
        <span className="kpi-name">{t(card.title)}</span><strong>{number(card.count)}</strong>
      </button>)}
    </section>
    <div className="operations-grid">
      <section className="panel operations-distribution">
        <div className="sectionhead"><h2>{t('Inventory by custody status')}</h2><button onClick={reports}>{t('View analysis')}</button></div>
        <div className="operations-section-body">
          <div className="custody-ring" style={{background:segments.length?'conic-gradient('+segments.join(',')+')':undefined}}>
            <div><strong>{number(trackedCount)}</strong><small>{t('Devices')}</small></div>
          </div>
          <div className="mobile-distribution" aria-hidden="true">{custodyStages.filter(status=>stock.status[status]>0).map(status=><i key={status} style={{flex:stock.status[status],background:custodyColors[status]}}/>)}</div>
          <div className="custody-legend">{custodyStages.filter(status=>!['other','stopped'].includes(status)||stock.status[status]>0).map(status=>
            <button key={status} onClick={()=>inventory({status})}>
              <i style={{background:custodyColors[status]}}/>{statusTitle(status)}<strong>{stock.status[status]}</strong>
            </button>)}</div>
        </div>
      </section>
      {canView('Approvals')&&<section className="panel operations-queue">
        <div className="sectionhead"><h2>{t(queue.length?'Requests needing your attention':'Pending requests')}</h2>
          <button onClick={()=>allRequests(queue.length>0)}>{t('View requests')}</button></div>
        <div className="operations-section-body">
          {requests.length===0&&<p className="operations-empty">{t('No pending requests')}</p>}
          {requests.map(request=><button className="operations-list-row" key={request.id} onClick={()=>openRequest(request.id)}>
            <span className="request-icon"><ClipboardCheck size={18}/></span><span className="request-info"><b>{t(kindTitle[requestKind(request.command)]||'Other')}</b><small><bdi className="mono">{requestCode(request)}</bdi> · <time dateTime={request.at}>{date(request.at)}</time></small></span>
            <span><strong>{request.allocation?.count??request.changes.filter(change=>(change.status??request.status)==='pending').length}</strong>
              <small>{t('Devices')}</small></span>
          </button>)}
        </div>
      </section>}
    </div>
    {flow.length>0&&<section className="panel operations-route">
      <div className="sectionhead"><h2>{t('Device operations')}</h2></div>
      <div className="operations-actions">{flow.map(step=><button key={step.label} onClick={step.action}>
        <step.icon size={18}/>{t(step.label)}<ArrowUpRight size={15}/>
      </button>)}</div>
    </section>}
    <section className="panel operations-exceptions">
      <div className="sectionhead"><h2>{t('Stock requiring attention')}</h2></div>
      <div className="operations-exception-grid">
        {([
          ['Available warehouse stock',stock.available,()=>inventory({status:'warehouse',flag:'available'})],
          ['Reserved by open requests',stock.reserved,()=>inventory({flag:'reserved'})],
          ['Bank intake awaiting approval',index.proposedIntakes,()=>allRequests(false,'intake')],
          ['Missing charger',stock.missingChargers,()=>inventory({flag:'missingCharger'})],
          ['Damaged devices',stock.damaged,()=>inventory({flag:'damage'})],
          ['Overdue maintenance',stock.overdue,()=>inventory({status:'maintenance',flag:'overdue'})],
        ] as const).map(([label,value,action])=><button key={label} onClick={action}><span>{t(label)}</span><strong>{value}</strong></button>)}
      </div>
    </section>
    <CustodyAging state={state} open={openDevice}/>
    <section className="panel operations-recent">
      <div className="sectionhead"><h2><History size={19}/>{t('Recent confirmed movements')}</h2><button onClick={register}>{t('Movement register')}</button></div>
      {recent.length===0?<p className="operations-empty operations-section-body">{t('No confirmed movements')}</p>:<div className="tablewrap"><table>
        <thead><tr>{['TID','Movement type','Custody transition','Time','Request code'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead>
        <tbody>{recent.map(event=><RecentMovement key={event.id} event={event} {...{index,location,openRequest,openDevice}}/>)}</tbody>
      </table></div>}
    </section>
  </div>;
}

function RecentMovement({event,index,location,openRequest,openDevice}: {
  event:Event; index:InventoryIndex; location:(device:Device)=>string; openRequest:(id:string)=>void; openDevice:(id:string)=>void;
}) {
  const request=index.requests.get(event.requestId);
  // The audit remains accessible from the register even if its device is archived.
  const device=index.devices.get(event.device);
  return <tr>
    <td>{device?<button className="textbutton mono" onClick={()=>openDevice(event.device)}>{event.tid}</button>:<b className="mono">{event.tid}</b>}</td>
    <td>{movementTitle(movementType(event))}</td>
    <td>{event.before?location(event.before):t('Bank')} {t('→')} {location(event.after)}</td>
    <td><time dateTime={event.at}>{date(event.at)}</time></td>
    <td>{request?<button className="textbutton mono" onClick={()=>openRequest(request.id)}>{requestCode(request)}</button>:'—'}</td>
  </tr>;
}
