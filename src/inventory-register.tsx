import React from 'react';
import {ArrowUpRight, Download, Package, Search} from 'lucide-react';
import {t} from './i18n';
import {labels,type Device, type State} from './engine';
import LastActionFilter,{type ActionDateFilter} from './last-action-filter';
import {InventoryScopeControls, flagLabels, statusTitle} from './inventory-controls';
import {filterInventory, inventoryStatus, inventoryStatuses, type InventoryFilter, type InventoryIndex, type InventoryScope, type InventoryStatus, type StockFlag} from './inventory-model';
import ReportExport from './report-export';
import {requestCode} from './workflow-rules';

type Props = {
  state:State;index:InventoryIndex;page:string;rows:Device[];filters:InventoryFilter;range?:InventoryFilter['date'];dates:ActionDateFilter;validDates:boolean;
  update:(filter:InventoryFilter)=>void;onDates:(dates:ActionDateFilter)=>void;clear:()=>void;tablePage:number;goToPage:(page:number)=>void;
  chosen:string[];toggle:(ids:string[],add:boolean)=>void;unselect:()=>void;actionLabel:string;canMove:boolean;canRestore?:boolean;
  openAction:()=>void;openDevice:(id:string)=>void;openRequest:(id:string)=>void;location:(device:Device)=>string;
  emptyAction?:{label:string;open:()=>void};download:(filename:string,rows:(string|undefined)[][])=>void;
};

function inventoryReportRows(rows:Device[],index:InventoryIndex,location:(device:Device)=>string) {
  const headers=['TID','Serial','Model','Bank','Status','Custodian / Location','Region','City','Approval',
    'Charger','Screen','Other damage','Previous serials','Updated (UTC)','Request code'];
  return [headers.map(t),...rows.map(device=>{
    const representative=index.reps.get(device.rep);
    const request=index.latestRequest.get(device.id);
    return [device.tid,device.serial,device.model,t(device.bank),t(labels[device.status]||statusTitle(inventoryStatus(device))),location(device),
      t(representative?.region||''),representative?.city,t(index.latestApproval.get(device.id)||''),
      t(device.condition.charger?'Included':'Missing'),t(device.condition.screen),device.condition.damage,device.serials.join(' | '),
      device.updated,request?requestCode(request):''];
  })];
}

export const inventoryPageSize=200;


export default function InventoryRegister({
  state,index,page,rows,filters,range,dates,validDates,update,onDates,clear,tablePage,goToPage,chosen,toggle,unselect,
  actionLabel,canMove,canRestore=false,openAction,openDevice,openRequest,location,download,emptyAction,
}:Props) {
  const [filtersOpen,setFiltersOpen]=React.useState(()=>typeof window==='undefined'||!window.matchMedia('(max-width:768px)').matches);
  const activeFilters=[filters.status,filters.approval,filters.flag,...Object.keys(filters.scope||{}),dates.period==='all'?'':dates.period].filter(Boolean).length;
  const selectable=page!=='Trash'||canRestore;
  const selected=new Set(chosen);
  const last=Math.max(0,Math.ceil(rows.length/inventoryPageSize)-1), visible=Math.min(tablePage,last);
  const displayed=rows.slice(visible*inventoryPageSize,(visible+1)*inventoryPageSize);
  const checked=displayed.length>0&&displayed.every(device=>selected.has(device.id));
  const hasFilters=!!(filters.query||filters.status||filters.approval||Object.keys(filters.scope||{}).length||filters.flag||dates.period!=='all');
  const title=page==='Trash'?'Trash & recovery':'Inventory register';
  const exportRows=selected.size?rows.filter(device=>selected.has(device.id)):rows;
  const report=()=>inventoryReportRows(exportRows,index,location);
  const counts=React.useMemo(()=>{
    const matching=validDates?filterInventory(state.devices,index,{...filters,status:undefined,date:range,archived:page==='Trash'}):[];
    const result=new Map<string,number>([['',matching.length]]);
    for(const device of matching){const status=inventoryStatus(device);result.set(status,(result.get(status)||0)+1);}
    return result;
  },[state.devices,index,filters,range?.from,range?.to,page,validDates]);
  function scopeChanged(scope:InventoryScope){update({...filters,scope});}
  return <section className="panel inventory-register">
    <div className="sectionhead"><div><h2>{t(title)}</h2><p role="status">{rows.length} {t('Matching devices')}</p></div>
      <div className="batch-actions">
        {hasFilters&&<button onClick={clear}>{t('Clear inventory filters')}</button>}
        {page==='Terminals'&&<button disabled={!rows.length} onClick={()=>download('arrab-terminals.csv',report())}><Download size={16}/>{t('Export CSV')}</button>}
        <ReportExport filename={page==='Assign'?'arrab-assignments.xlsx':page==='Trash'?'arrab-archived-inventory.xlsx':'arrab-inventory.xlsx'}
          title={page==='Assign'?'Assign':page==='Trash'?'Trash':'Inventory register'} count={exportRows.length} getRows={report}/>
      </div>
    </div>
    <div className="toolbar inventory-searchbar">
      <div className="search"><Search size={17}/><input aria-label={t('Search terminals')} placeholder={t('Search TID, serial or representative…')}
        value={filters.query||''} onChange={event=>update({...filters,query:event.target.value})}/></div>
    </div>
    {page!=='Trash'&&<div className="status-switch" role="group" aria-label={t('Filter by device status')}>
      {(['',...inventoryStatuses] as const).filter(status=>status!=='other'||counts.has(status)).map(status=><button type="button"
        key={status} aria-pressed={(filters.status||'')===status} onClick={()=>update({...filters,status:status||undefined})}>
        {status?statusTitle(status):t('All')}<span>{counts.get(status)||0}</span></button>)}
    </div>}
    <div className="filter-toggle"><button type="button" aria-expanded={filtersOpen} aria-controls="device-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>{t('Inventory filters')} {activeFilters>0&&<b>({activeFilters})</b>}</button></div>
    {filtersOpen&&<div id="device-filters" className="inventory-filter-grid" role="group" aria-label={t('Inventory filters')}>
      <label>{t('Status')}<select value={filters.status||''} onChange={event=>update({...filters,status:(event.target.value||undefined) as InventoryStatus|undefined})}>
        <option value="">{t('All statuses')}</option>
        {inventoryStatuses.map(status=><option key={status} value={status}>{statusTitle(status)}</option>)}
      </select></label>
      <label>{t('Approval')}<select value={filters.approval||''} onChange={event=>update({...filters,approval:event.target.value})}>
        <option value="">{t('All approval statuses')}</option>
        {['pending','approved','rejected','withdrawn'].map(status=><option key={status} value={status}>{t(status)}</option>)}
      </select></label>
      {page!=='Trash'&&<label>{t('Filter by stock condition')}<select value={filters.flag||''} onChange={event=>update({...filters,flag:(event.target.value||undefined) as StockFlag|undefined})}>
        <option value="">{t('All')}</option>{Object.entries(flagLabels).map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}
      </select></label>}
      <InventoryScopeControls state={state} index={index} scope={filters.scope||{}} change={scopeChanged}/>
      <LastActionFilter value={dates} onChange={onDates}/>
    </div>}
    {chosen.length>0&&<div className="selection">
      <b>{chosen.length} {t('selected')}</b>
      <button disabled={!canMove} onClick={openAction}>{t(actionLabel)} <ArrowUpRight size={15}/></button>
      <button onClick={unselect}>{t('Clear')}</button>
    </div>}
    <div className="tablewrap mobile-records"><table><thead><tr>
      {selectable&&<th><input type="checkbox" aria-label={t('Select devices on this page')} checked={checked} disabled={!displayed.length}
        onChange={event=>toggle(displayed.map(device=>device.id),event.target.checked)}/></th>}
      {['TERMINAL / SERIAL','MODEL & BANK','STATUS','CUSTODY / LOCATION','CONDITION','Request code'].map(label=><th key={label} scope="col">{t(label)}</th>)}
    </tr></thead><tbody>{displayed.map(device=>{
      const representative=index.reps.get(device.rep);
      const approval=index.latestApproval.get(device.id);
      const request=index.latestRequest.get(device.id);
      return <tr key={device.id} className="approval-row">
        {selectable&&<td data-label={t('Select')}><input type="checkbox" aria-label={t('Select ') + device.tid} checked={selected.has(device.id)}
          onChange={event=>toggle([device.id],event.target.checked)}/></td>}
        <td data-label={t('Terminal / serial')}><button className="textbutton mono" onClick={()=>openDevice(device.id)}>{device.tid}</button><small className="mono" dir="ltr">{device.serial}</small></td>
        <td data-label={t('Model & bank')}><b>{device.model}</b><small>{t(device.bank)}</small></td>
        <td data-label={t('Status')}><span className={'badge '+device.status}>{t(labels[device.status]||statusTitle(inventoryStatus(device)))}</span>
        </td>
        <td data-label={t('Custodian / Location')}>{location(device)}<small>{[representative?.region&&t(representative.region),representative?.city].filter(Boolean).join(' · ')}</small></td>
        <td data-label={t('Condition')}>{t(device.condition.screen)}<small>{t(device.condition.charger?'Charger included':'Charger missing')}</small></td>
        <td data-label={t('Request code')}>{request?<button className="textbutton mono" onClick={()=>openRequest(request.id)}>{requestCode(request)}</button>:'—'}{approval&&<small className={'approval-indicator '+approval}>● {t(approval)}</small>}</td>
      </tr>;
    })}</tbody></table></div>
    {!rows.length&&<div className="empty"><Package size={36}/><h3>{t(!validDates?'Choose both dates to analyze this period':hasFilters?'No inventory matches these filters':'No devices')}</h3>{hasFilters?<button onClick={clear}>{t('Clear inventory filters')}</button>:emptyAction&&<button onClick={emptyAction.open}>{t(emptyAction.label)}</button>}</div>}
    <div className="tablefoot">{t('Showing')} {rows.length?visible*inventoryPageSize+1:0}–{Math.min((visible+1)*inventoryPageSize,rows.length)} {t('of')} {rows.length}
      <button disabled={visible===0} onClick={()=>goToPage(visible-1)}>{t('Previous')}</button>
      <button disabled={visible>=last} onClick={()=>goToPage(visible+1)}>{t('Next')}</button>
      <span>{t('Up to 200 devices per batch · All times in Riyadh')}</span></div>
  </section>;
}
