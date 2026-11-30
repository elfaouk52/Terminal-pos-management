import React from 'react';
import {t,workspaceLocale} from './i18n';
import {validateReceipt,type ServiceReceipt} from './service-receipt';

export type ReceiptDraft = {reference?:string; work:string; operating:string; cost:string};
export const blankReceipt: ReceiptDraft = {work:'',operating:'',cost:''};
export function receiptValues(draft:ReceiptDraft = blankReceipt) {
  return validateReceipt({reference:draft.reference,work:draft.work, operating:draft.operating, costSar:draft.cost===''?null:Number(draft.cost)});
}
export function ServiceFields({value=blankReceipt,onChange,failed=false}:{failed?:boolean;value?:ReceiptDraft;onChange:(value:ReceiptDraft)=>void}) {
  return <div className="formgrid">
    <label>{t('Service reference for this serial (if different)')}<input maxLength={150} value={value.reference||''} onChange={e=>onChange({...value,reference:e.target.value})}/></label>
    <label>{t('Repair result / work performed')} *<textarea required maxLength={1000} value={value.work} rows={2} onChange={e=>onChange({...value,work:e.target.value})}/></label>
    <label>{t('Condition after service')} *<select required value={value.operating} onChange={e=>onChange({...value,operating:e.target.value})}>
      <option value="">{t('Select…')}</option>{!failed&&<option value="working">{t('Working')}</option>}<option value="faulty">{t('Still faulty')}</option>
    </select></label>
    <label>{t('Repair cost (SAR)')}<input type="number" min="0" step="0.01" inputMode="decimal" value={value.cost} onChange={e=>onChange({...value,cost:e.target.value})}/>
      <small>{t('Enter zero for a free repair. Leave blank if unknown.')}</small></label>
  </div>;
}
export function ReceiptSummary({receipt}:{receipt?:ServiceReceipt}) {
  if (!receipt) return null;
  return <div className="receipt-summary"><b>{t(receipt.operating==='working'?'Working':'Still faulty')}</b>
    <span>{receipt.work}</span>{receipt.reference&&<span>{t('Service reference')} · <bdi>{receipt.reference}</bdi></span>}<span>{t('Repair cost (SAR)')} · {receipt.costSar===null?t('Not recorded'):new Intl.NumberFormat(workspaceLocale(),{style:'currency',currency:'SAR'}).format(receipt.costSar)}</span></div>;
}
