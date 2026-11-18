import {applyCommand as command,Identity,State} from '../src/engine';
export const deviceManager:Identity={id:'dm',name:'Device manager',role:'DeviceManagers'};
export const operationsManager:Identity={id:'om',name:'Operations manager',role:'OperationsManagers'};
export function applyConfirmed(source:State,c:any,_actor='fixture'):State{
 const s=command(source,c,deviceManager.name,deviceManager);
 return c.type==='settings'?s:command(s,{type:'approve',requestId:s.requests![0].id},operationsManager.name,operationsManager);
}
