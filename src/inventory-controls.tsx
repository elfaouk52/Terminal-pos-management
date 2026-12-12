import {useMemo} from 'react';
import {t} from './i18n';
import {actions, labels, type State} from './engine';
import {
  dimensionOptions, inventoryDimensions, type InventoryDimension, type InventoryIndex,
  type InventoryScope, type InventoryStatus, type MovementType, type StockFlag,
} from './inventory-model';

export const dimensionLabels: Record<InventoryDimension, string> = {
  bank: 'Bank', model: 'Model', warehouse: 'Warehouse', rep: 'Representative', supervisor:'Supervisor', region: 'Region', city: 'City',
};

export const flagLabels: Record<StockFlag, string> = {
  available: 'Available warehouse stock', reserved: 'Reserved by open requests',
  missingCharger: 'Missing charger', damage: 'Damaged devices', overdue: 'Overdue maintenance',
  bankEligible: 'Eligible for bank return',
};

export const statusTitle = (status: InventoryStatus) => t(status==='other'?'Unclassified status':status==='stopped'?'Stopped devices':labels[status]);
export const movementTitle = (type: MovementType) => t(type==='intake'?'Bank intake':actions[type]||'Other movement');
export const movementActionTitle = (action:string) => action.replace(/^(requested|approved|rejected|withdrawn):\s*/i,'')
  .split(' + ').map(t).join(' · ');

export function dimensionTitle(index: InventoryIndex, dimension: InventoryDimension, value: string) {
  if (dimension==='supervisor') return value ? index.supervisors.get(value)?.name||value : t('No supervisor');
  if (dimension==='rep') return value ? index.reps.get(value)?.name || value : t('No representative');
  if (!value) return t(dimension==='warehouse'?'Outside warehouse':'Not recorded');
  return dimension==='model'||dimension==='city'?value:t(value);
}

export function InventoryScopeControls({state,index,scope,change}: {
  state: State; index: InventoryIndex; scope: InventoryScope; change: (scope: InventoryScope) => void;
}) {
  const options=useMemo(()=>inventoryDimensions.map(dimension=>({dimension,values:dimensionOptions(state,index,dimension)})),[state,index]);
  return <div className="inventory-facets" role="group" aria-label={t('Inventory filters')}>
    {options.map(({dimension,values})=>{
      if(!values.length&&scope[dimension]===undefined)return null;
      return <label key={dimension}>{t(dimensionLabels[dimension])}
        <select value={scope[dimension]===undefined?'':'value:'+scope[dimension]} onChange={event=>{
          const next={...scope};
          if(event.target.value)next[dimension]=event.target.value.slice(6);
          else delete next[dimension];
          change(next);
        }}>
          <option value="">{t('All')}</option>
          {values.map(value=><option key={value} value={'value:'+value}>{dimensionTitle(index,dimension,value)}</option>)}
        </select>
      </label>;
    })}
  </div>;
}
