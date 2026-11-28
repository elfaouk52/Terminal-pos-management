import {serialKey} from './workflow-rules';
export function reconcile(expected:string[],scans:string[]){
  const remaining=new Set(expected.map(serialKey));
  const extra=scans.flatMap((serial,index)=>remaining.delete(serialKey(serial))?[]:[{serial,index}]);
  const missing=expected.filter(serial=>remaining.has(serialKey(serial)));
  return {extra,missing,matched:expected.length>0 && !missing.length && !extra.length};
}
