import {CustodyRequest,Identity,State} from './engine';
import {canDecide} from './requests';
import {mayCheckAllocation,mayPrepareAllocation,mayReviewAllocation} from './workflow-rules';

export function actionableRequests(state:State,identity:Identity|null):CustodyRequest[]{
 return (state.requests||[]).filter(request=>canDecide(request,identity,state)||mayCheckAllocation(request,identity)||mayPrepareAllocation(request,identity)||mayReviewAllocation(request,identity));
}

export function createdReviewIds(command:string,before:State,after:State,actorId:string):string[]{
 if(!['intake','action','scanBatch'].includes(command))return [];
 const known=new Set(before.requests?.map(request=>request.id));
 return (after.requests||[]).filter(request=>!known.has(request.id)&&request.actorId===actorId&&
  request.changes.some(change=>(change.status??request.status)==='pending')).map(request=>request.id);
}
