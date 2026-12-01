import {confirmedMovement,type CustodyRequest,type Device,type State} from './engine';

const dayMs=86400000;
const riyadhOffset=3*3600000;
export type Balance={total:number;warehouse:number;assigned:number;maintenance:number;pending:number};
function apply(balance:Balance,device:Device|null,sign:number){
  if(!device||device.archived)return;
  balance.total+=sign;
  if(device.status==='warehouse'||device.status==='assigned'||device.status==='maintenance')balance[device.status]+=sign;
}
function closedAt(request:CustodyRequest){
  if(request.status==='pending')return Infinity;
  const dates=[request.decision?.at,request.allocation?.history.at(-1)?.at,...request.changes.map(ch=>ch.decision?.at)].filter(Boolean);
  return Date.parse(dates.sort().at(-1)||request.at);
}
// Work back from confirmed balances. Only show a day if the ledger already existed.
export function stockHistory(state:State,now=Date.now()):(Balance|null)[]{
  const balance:Balance={total:0,warehouse:0,assigned:0,maintenance:0,pending:0};
  state.devices.forEach(device=>apply(balance,device,1));
  const events=state.events.filter(confirmedMovement).map(event=>({event,time:Date.parse(event.at)})).sort((a,b)=>b.time-a.time);
  const requests=(state.requests||[]).map(r=>({start:Date.parse(r.at),end:closedAt(r)}));
  const first=requests.reduce((earliest,r)=>Math.min(earliest,r.start),events.at(-1)?.time??Infinity);
  const start=Math.floor((now+riyadhOffset)/dayMs)*dayMs-riyadhOffset;
  let cursor=0;
  const result:(Balance|null)[]=[];
  for(let daysBack=0;daysBack<7;daysBack++){
    const end=daysBack===0?now:start-(daysBack-1)*dayMs-1;
    while(cursor<events.length&&events[cursor].time>end){
      const {event}=events[cursor++];apply(balance,event.after,-1);apply(balance,event.before,1);
    }
    const pending=requests.filter(r=>r.start<=end&&r.end>end).length;
    result.unshift(end<first?null:{...balance,pending});
  }
  return result;
}
