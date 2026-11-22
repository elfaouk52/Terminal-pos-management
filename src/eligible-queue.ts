import type {CustodyRequest,Identity} from './engine';
import {canDecide,itemStatus} from './requests';

export function eligibleQueue(requests:CustodyRequest[],identity:Identity|null){
 return requests.filter(r=>canDecide(r,identity)).map(request=>({
  ...request,
  changes:request.changes.filter(change=>itemStatus(request,change)==='pending')
 }));
}
