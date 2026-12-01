import ScrollableTable from './scrollable-table';
import React, {useState} from 'react';
import {t} from './i18n';
import {confirmedMovement,type State} from './engine';
import LastActionFilter, {noActionDateFilter, type ActionDateFilter} from './last-action-filter';
import {actionDateRange,type DateRange} from './last-action-date';
import ReportExport from './report-export';
import {dimensionLabels, dimensionTitle, InventoryScopeControls, movementTitle, statusTitle} from './inventory-controls';
import {filterInventory, inventoryDimensions, inventoryGroups, movementAnalysis, movementType, movementTypes, stockSummary,
  type InventoryDimension, type InventoryIndex, type InventoryScope, type MovementType} from './inventory-model';
import type {StockFocus} from './workspace-home';

export type ActivityFocus = {dates?:ActionDateFilter;reportRange?:DateRange;bank?:string;type?:MovementType;confirmed?:boolean;device?:string;request?:string};

export default function InventoryAnalytics({state,index,inventory,activity}: {
  state:State;index:InventoryIndex;inventory:(focus:StockFocus)=>void;activity:(filter:ActivityFocus)=>void;
}) {
  const [scope,setScope]=useState<InventoryScope>({});
  const [dimension,setDimension]=useState<InventoryDimension>('bank');
  const devices=filterInventory(state.devices,index,{scope});
  const breakdown=inventoryGroups(devices,index,dimension,dimension==='bank'?(scope.bank?[scope.bank]:state.banks):[]);
  const total=stockSummary(devices,index);
  const showOther=total.status.other>0;
  const headings=[dimensionLabels[dimension],'Devices in company custody','In warehouse','With representative','Under maintenance',
    'Returned to bank',...(total.status.stopped?['Stopped devices']:[]),...(showOther?['Unclassified status']:[]),'Chargers','Missing charger','Damaged devices','Overdue maintenance','Reserved by open requests'];

  function figures(row:typeof total) {
    return [row.inCustody,row.status.warehouse,row.status.assigned,row.status.maintenance,row.status.terminated,
      ...(total.status.stopped?[row.status.stopped]:[]),...(showOther?[row.status.other]:[]),row.chargers,row.missingChargers,row.damaged,row.overdue,row.reserved];
  }
  return <div className="operations-home">
    <section className="panel inventory-analysis">
      <div className="sectionhead"><div><h2>{t('Current inventory analysis')}</h2>
        <p className="results-count" role="status">{devices.length} {t('Matching devices')}</p>
        <p>{t('Confirmed custody balances and condition at the time of viewing.')}</p></div>
        <ReportExport filename="arrab-inventory-analysis.xlsx" title="Inventory analysis" count={breakdown.length}
          getRows={()=>[headings.map(t),...breakdown.map(row=>[dimensionTitle(index,dimension,row.value),...figures(row)]),[t('Total'),...figures(total)]]}/>
      </div>
      <div className="filter-strip"><InventoryScopeControls state={state} index={index} scope={scope} change={setScope}/>
      <div className="toolbar analytics-group">
        <label>{t('Group inventory by')}<select value={dimension} onChange={event=>setDimension(event.target.value as InventoryDimension)}>
          {inventoryDimensions.map(value=><option value={value} key={value}>{t(dimensionLabels[value])}</option>)}
        </select></label>
        {Object.keys(scope).length>0&&<button onClick={()=>setScope({})}>{t('Clear inventory filters')}</button>}
        <button onClick={()=>inventory({scope})}>{t('Open matching inventory')}</button>
      </div>
      </div><ScrollableTable label="Current inventory analysis"><table>
        <thead><tr>{headings.map(heading=><th key={heading} scope="col">{t(heading)}</th>)}</tr></thead>
        <tbody>{breakdown.map(row=>{
          const focused={...scope,[dimension]:row.value};
          const statusCells=[
            ['warehouse',row.status.warehouse],['assigned',row.status.assigned],['maintenance',row.status.maintenance],['terminated',row.status.terminated],
            ...(total.status.stopped?[['stopped',row.status.stopped] as const]:[]),...(showOther?[['other',row.status.other] as const]:[]),
          ] as const;
          return <tr key={row.value}>
            <th scope="row"><button className="textbutton" onClick={()=>inventory({scope:focused})}>{dimensionTitle(index,dimension,row.value)}</button></th>
            <td>{row.inCustody}</td>
            {statusCells.map(([status,count])=><td key={status}>{count>0?
              <button className="textbutton" aria-label={statusTitle(status)+' '+count} onClick={()=>inventory({scope:focused,status})}>{count}</button>:0}</td>)}
            <td>{row.chargers}</td><td>{row.missingChargers}</td><td>{row.damaged}</td><td>{row.overdue}</td><td>{row.reserved}</td>
          </tr>;
        })}</tbody>
        {breakdown.length>0&&<tfoot><tr><th scope="row">{t('Total')}</th>{figures(total).map((value,index)=><td key={headings[index+1]}>{value}</td>)}</tr></tfoot>}
      </table></ScrollableTable>
      {!devices.length&&<p className="operations-empty operations-section-body">{t(index.tracked.length?'No inventory matches these filters':'No devices')}</p>}
    </section>
    <ConfirmedActivity state={state} activity={activity}/>
  </div>;
}

function ConfirmedActivity({state,activity}: {state:State;activity:(filter:ActivityFocus)=>void}) {
  const [dates,setDates]=useState<ActionDateFilter>({...noActionDateFilter,period:'month'});
  const [bank,setBank]=useState('');
  const range=actionDateRange(dates.period,dates.from,dates.to,Date.now());
  const ready=dates.period!=='custom'||!!range;
  const events=ready?movementAnalysis(state.events,range,bank):[];
  const hasConfirmed=state.events.some(confirmedMovement);
  const activeFilters=!!bank||dates.period!=='all';
  const counts=new Map<MovementType,number>();
  for(const event of events){
    const type=movementType(event);
    counts.set(type,(counts.get(type)||0)+1);
  }
  const summary=movementTypes.map(type=>({type,count:counts.get(type)||0}));
  const max=Math.max(...summary.map(row=>row.count),1);
  const banks=[...new Set([...state.banks,...state.events.map(event=>event.after.bank).filter(Boolean)])];
  return <section className="panel activity-analysis">
    <div className="sectionhead">
      <div><h2>{t('Confirmed activity by period')}</h2><p>{t('Closed movements, counted once per device and action.')}</p></div>
      <ReportExport filename="arrab-confirmed-activity.xlsx" title="Confirmed activity" count={events.length}
        getRows={()=>[[t('Movement type'),t('Movement count')],...summary.map(row=>[movementTitle(row.type),row.count]),[t('Total'),events.length]]}/>
    </div>
    <div className="filter-strip"><LastActionFilter value={dates} onChange={setDates} label="Movement date"/>
    <div className="toolbar">
      <label>{t('Bank')}<select value={bank} onChange={event=>setBank(event.target.value)}>
        <option value="">{t('All banks')}</option>{banks.map(value=><option key={value} value={value}>{t(value)}</option>)}
      </select></label>
      <button disabled={!ready||!events.length} onClick={()=>activity({dates,reportRange:range??undefined,bank,confirmed:true})}>{t('Open confirmed movements')} ({events.length})</button>
      {activeFilters&&hasConfirmed&&<button onClick={()=>{setBank('');setDates(noActionDateFilter);}}>{t('Clear filters')}</button>}
    </div>
    </div><div className="operations-section-body activity-bars">
      <span className="results-count" role="status">{t('Movement count')} · {events.length}</span>
      {!ready&&<p className="operations-empty">{t('Choose both dates to analyze this period')}</p>}
      {ready&&!events.length&&<p className="operations-empty">{t(hasConfirmed?'No confirmed movements in this period':'No confirmed movements yet.')}</p>}
      {events.length>0&&summary.filter(row=>row.count).map(row=>
        <button key={row.type} className="activity-bar-row" onClick={()=>activity({dates,reportRange:range??undefined,bank,type:row.type,confirmed:true})}>
          <span>{movementTitle(row.type)}</span>
          <span className="activity-bar" aria-hidden="true"><i style={{width:(row.count/max*100)+'%'}}/></span>
          <strong>{row.count}</strong>
        </button>)}
    </div>
  </section>;
}
