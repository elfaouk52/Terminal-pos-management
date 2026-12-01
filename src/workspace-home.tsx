import {actions} from './engine';
import {stockHistory,type Balance} from './stock-history';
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

function relativeTime(at:string){
  const minutes=Math.round((Date.parse(at)-Date.now())/60000),format=new Intl.RelativeTimeFormat(workspaceLocale(),{numeric:'auto'});
  if(Math.abs(minutes)<60)return format.format(minutes,'minute');
  const hours=Math.round(minutes/60);
  return Math.abs(hours)<24?format.format(hours,'hour'):format.format(Math.round(hours/24),'day');
}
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
  const history=React.useMemo(()=>stockHistory(state),[state]);
  const banks=React.useMemo(()=>{
    const counts=new Map(state.banks.map(bank=>[bank,0]));
    index.tracked.forEach(device=>counts.set(device.bank,(counts.get(device.bank)||0)+1));
    return [...counts].sort((a,b)=>b[1]-a[1]);
  },[state.banks,index]);
  const recent=movementAnalysis(state.events).slice(0,6);
  const cutoff=Date.now()-86_400_000;
  const oldRequests=pending.filter(request=>Date.parse(request.at)<cutoff).length;
  const requests=[...(queue.length?queue:pending)].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,5);
  const trackedCount=custodyStages.reduce((sum,status)=>sum+stock.status[status],0);
  let share=0;
  const segments=custodyStages.filter(status=>stock.status[status]>0).map(status=>{
    const start=share;
    share+=100*stock.status[status]/trackedCount;
    return custodyColors[status]+' '+start+'% '+share+'%';
  });
  const cards=[
    {metric:'total',title:'Total devices',count:trackedCount,icon:TabletSmartphone,tone:'green',action:()=>inventory({}),allowed:canInventory},
    {metric:'warehouse',title:'In warehouse',count:stock.status.warehouse,icon:Warehouse,tone:'blue',action:()=>inventory({status:'warehouse'}),allowed:canInventory},
    {metric:'assigned',title:'With representatives',count:stock.status.assigned,icon:Boxes,tone:'green',allowed:canInventory,action:()=>inventory({status:'assigned'})},
    {metric:'maintenance',title:'Under maintenance',count:stock.status.maintenance,icon:Wrench,tone:'amber',allowed:canView('Maintenance'),action:maintenance},
    {metric:'pending',title:'Pending requests',count:pending.length,icon:ClipboardCheck,tone:'rose',allowed:canView('Approvals'),action:()=>allRequests(false)},
  ] as const;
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
        <BalanceTrend history={history} metric={card.metric}/>
      </button>)}
    </section>
    <div className="operations-grid">
      <section className="panel operations-distribution">
        <div className="sectionhead"><h2>{t('Inventory by custody status')}</h2>{canView('Reports')&&<button onClick={reports}>{t('View analysis')}</button>}</div>
        <div className="operations-section-body">
          <div className="custody-ring" style={{background:segments.length?'conic-gradient('+segments.join(',')+')':undefined}}>
            <div><strong>{number(trackedCount)}</strong><small>{t('Devices')}</small></div>
          </div>
          <div className="mobile-distribution" aria-hidden="true">{custodyStages.filter(status=>stock.status[status]>0).map(status=><i key={status} style={{flex:stock.status[status],background:custodyColors[status]}}/>)}</div>
          <div className="custody-legend">{custodyStages.filter(status=>!['other','stopped'].includes(status)||stock.status[status]>0).map(status=>
            <button key={status} disabled={!canInventory} onClick={()=>inventory({status})}>
              <i style={{background:custodyColors[status]}}/>{statusTitle(status)}<strong>{number(stock.status[status])} <small>({new Intl.NumberFormat(workspaceLocale(),{style:'percent',maximumFractionDigits:0}).format(trackedCount?stock.status[status]/trackedCount:0)})</small></strong>
            </button>)}</div>
        </div>
      </section>
      {canView('Approvals')&&<section className="panel operations-queue">
        <div className="sectionhead"><h2>{t(queue.length?'Requests needing your attention':'Pending requests')}</h2>
          <button onClick={()=>allRequests(queue.length>0)}>{t('View requests')}</button></div>
        <div className="operations-section-body">
          {requests.length===0&&<p className="operations-empty">{t('No pending requests')}</p>}
          {requests.map(request=><button className="operations-list-row" key={request.id} onClick={()=>openRequest(request.id)}>
            <span className="request-icon"><ClipboardCheck size={18}/></span><span className="request-info"><b>{t(request.allocation?'Device allocation request':actions[request.command.action]||kindTitle[requestKind(request.command)]||'Other')}</b><small><bdi className="mono">{requestCode(request)}</bdi> · <time dateTime={request.at} title={date(request.at)}>{relativeTime(request.at)}</time></small></span>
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
          ...(canView('Approvals')?[['Requests older than 24 hours',oldRequests,()=>allRequests(false,'aged')] as const]:[]),
          ['Bank intake awaiting approval',index.proposedIntakes,()=>allRequests(false,'intake')],
          ['Missing charger',stock.missingChargers,()=>inventory({flag:'missingCharger'})],
          ['Damaged devices',stock.damaged,()=>inventory({flag:'damage'})],
          ['Overdue maintenance',stock.overdue,()=>inventory({status:'maintenance',flag:'overdue'})],
        ] as const).map(([label,value,action])=><button key={label} onClick={action}><span>{t(label)}</span><strong>{value}</strong></button>)}
      </div>
    </section>
    <section className="panel bank-distribution"><div className="sectionhead"><h2>{t('Devices by issuing bank')}</h2></div>
      <div className="bank-bars">{banks.map(([bank,count])=><button key={bank} disabled={!canInventory} onClick={()=>inventory({scope:{bank}})}>
        <span>{t(bank)}</span><span aria-hidden="true"><i style={{width:(trackedCount?count*100/trackedCount:0)+'%'}}/></span><b>{number(count)}</b>
      </button>)}</div>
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

function BalanceTrend({history,metric}:{history:(Balance|null)[];metric:keyof Balance}){
  if(history.some(day=>!day))return null;
  const values=history.map(day=>day![metric]),high=Math.max(1,...values);
  const change=values[6]-values[0];
  return <span className="balance-trend"><span className="trend-bars" aria-hidden="true">{values.map((value,i)=>
    <i key={i} style={{height:Math.max(8,value*100/high)+'%'}}/>)}</span><small><bdi>{new Intl.NumberFormat(workspaceLocale(),{signDisplay:'exceptZero'}).format(change)}</bdi> · {t('Last 7 days')}</small></span>;
}
