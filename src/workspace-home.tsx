import CustodyAging from './custody-aging';
import React from 'react';
import {ArrowDownToLine, ArrowDownUp, ArrowLeftRight, ArrowUpRight, Boxes, ClipboardCheck, History, Warehouse, Wrench} from 'lucide-react';
import {t, workspaceLocale} from './i18n';
import type {CustodyRequest, Device, Event, State} from './engine';
import {movementAnalysis, movementType, type InventoryFilter, type InventoryIndex, type InventoryStatus} from './inventory-model';
import {movementTitle, statusTitle} from './inventory-controls';
import {requestCode} from './workflow-rules';
import {requestKind} from './requests';

export const custodyColors: Record<InventoryStatus,string> = {
  warehouse:'#1686ad', assigned:'#6254ae', maintenance:'#9a580e', terminated:'#52677b', other:'#8b5664',
};

const custodyStages=['warehouse','assigned','maintenance','terminated','other'] as const;
const kindTitle: Record<string,string> = {
  intake:'Bank intake', assign:'Assign to representative', terminate:'Return to bank',
  warehouse:'Warehouse return', maintenance:'Maintenance', update:'Device update', other:'Other',
};

export type StockFocus = Pick<InventoryFilter,'scope'|'status'|'flag'>;

type OverviewProps = {
  state: State;
  index: InventoryIndex;
  stock: ReturnType<typeof import('./inventory-model').stockSummary>;
  queue: CustodyRequest[];
  pending: CustodyRequest[];
  canReceive: boolean;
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
  state,index,stock,queue,pending,canReceive,location,receive,assign,maintenance,reports,allRequests,
  openRequest,openDevice,register,inventory,
}:OverviewProps) {
  const recent=movementAnalysis(state.events).slice(0,6);
  const requests=(queue.length?queue:pending).slice(0,5);
  const trackedCount=custodyStages.reduce((sum,status)=>sum+stock.status[status],0);
  let share=0;
  const segments=custodyStages.filter(status=>stock.status[status]>0).map(status=>{
    const start=share;
    share+=100*stock.status[status]/trackedCount;
    return custodyColors[status]+' '+start+'% '+share+'%';
  });
  const cards=[
    {title:'Available warehouse stock',count:stock.available,icon:Warehouse,tone:'blue',action:()=>inventory({status:'warehouse',flag:'available'})},
    {title:'With representatives',count:stock.status.assigned,icon:Boxes,tone:'violet',action:()=>inventory({status:'assigned'})},
    {title:'Under maintenance',count:stock.status.maintenance,icon:Wrench,tone:'amber',action:maintenance},
    {title:'Pending requests',count:pending.length,icon:ClipboardCheck,tone:'navy',action:()=>allRequests(false)},
  ];
  const flow=[
    ...(canReceive?[{label:'Receive devices',icon:ArrowDownToLine,action:receive}]:[]),
    {label:'Assign devices',icon:Boxes,action:assign},
    {label:'Warehouse return',icon:ArrowDownUp,action:()=>inventory({status:'assigned'},'warehouse')},
    {label:'Maintenance',icon:Wrench,action:maintenance},
    {label:'Return to bank',icon:ArrowLeftRight,action:()=>inventory({flag:'bankEligible'},'terminate')},
  ];
  return <div className="operations-home">
    <section className="operations-kpis" aria-label={t('Inventory indicators')}>
      {cards.map(card=><button className="panel operations-kpi" key={card.title} onClick={card.action}>
        <span className={'operations-icon '+card.tone}><card.icon size={20}/></span>
        <span>{t(card.title)}<strong>{card.count}</strong></span>
        <ArrowUpRight size={16} aria-hidden="true"/>
      </button>)}
    </section>
    <section className="panel operations-route">
      <div className="sectionhead"><h2>{t('Device operations')}</h2></div>
      <div className="operations-actions">{flow.map(step=><button key={step.label} onClick={step.action}>
        <step.icon size={18}/>{t(step.label)}<ArrowUpRight size={15}/>
      </button>)}</div>
    </section>
    <div className="operations-grid">
      <section className="panel operations-distribution">
        <div className="sectionhead"><h2>{t('Inventory by custody status')}</h2><button onClick={reports}>{t('View analysis')}</button></div>
        <div className="operations-section-body">
          <div className="custody-ring" style={{background:segments.length?'conic-gradient('+segments.join(',')+')':undefined}}>
            <div><strong>{stock.inCustody}</strong><small>{t('Devices in company custody')}</small></div>
          </div>
          <div className="custody-legend">{custodyStages.filter(status=>status!=='other'||stock.status.other>0).map(status=>
            <button key={status} onClick={()=>inventory({status})}>
              <i style={{background:custodyColors[status]}}/>{statusTitle(status)}<strong>{stock.status[status]}</strong>
            </button>)}</div>
        </div>
      </section>
      <section className="panel operations-queue">
        <div className="sectionhead"><h2>{t(queue.length?'Requests needing your attention':'Pending requests')}</h2>
          <button onClick={()=>allRequests(queue.length>0)}>{t('View requests')}</button></div>
        <div className="operations-section-body">
          {requests.length===0&&<p className="operations-empty">{t('No pending requests')}</p>}
          {requests.map(request=><button className="operations-list-row" key={request.id} onClick={()=>openRequest(request.id)}>
            <span><b dir="ltr" className="mono">{requestCode(request)}</b><small>{t(kindTitle[requestKind(request.command)]||'Other')}</small></span>
            <span><strong>{request.allocation?.count??request.changes.filter(change=>(change.status??request.status)==='pending').length}</strong>
              <small>{t('Devices')}</small></span>
          </button>)}
        </div>
      </section>
    </div>
    <section className="panel operations-exceptions">
      <div className="sectionhead"><h2>{t('Stock requiring attention')}</h2></div>
      <div className="operations-exception-grid">
        {([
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
