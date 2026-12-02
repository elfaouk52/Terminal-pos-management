import {applyCommand, emptyState, type Identity, type State} from './engine';
import {sampleAccounts, type AccountProfile} from './demo-accounts';
import type {StaffRole} from './account-permissions';

export function demoIdentity(role:StaffRole|'Owner',accounts:AccountProfile[]) {
  if(role==='Owner')return {id:'demo-Owner',role:'Owner' as const,isOwner:true,name:'Demo user',code:'DEMO-ADMIN',email:'admin@example.test'};
  const account=accounts.find(user=>user.role===role);
  if(!account)return null;
  return {id:account.sub,name:account.name,staffRole:role,email:account.email,code:account.code,
    role:role==='FinanceLead'||role==='FinanceOfficer'?role:'OperationsManagers' as const,
    canEdit:true,permissions:account.permissions,allowedPages:account.allowedPages};
}

// Use the same command handlers as the workspace. The example history and open
// requests can then be inspected and decided using the regular staff accounts.
export function createDemoWorkspace(accounts=sampleAccounts()):State {
  let state:State={...emptyState(),roleWorkflow:true};
  const finance1=demoIdentity('FinanceLead',accounts)!;
  const finance2=demoIdentity('FinanceOfficer',accounts)!;
  const operations=demoIdentity('Operations1',accounts)!;
  const owner=demoIdentity('Owner',accounts)!;
  const condition={charger:true,screen:'Good',damage:''};
  const today=new Date().toISOString().slice(0,10);
  function act(actor:Identity,command:Record<string,unknown>){
    state=applyCommand(state,command,actor.name,actor);
  }
  function approveLatest(actor:Identity){
    act(actor,{type:'approve',requestId:state.requests![0].id});
  }
  function device(tid:number){
    return state.devices.find(item=>item.tid==='DEMO-'+tid)!;
  }
  function move(actor:Identity,action:string,tids:number[],note:string,fields:Record<string,unknown>={}){
    act(actor,{type:'action',action,ids:tids.map(tid=>device(tid).id),condition,note,...fields});
  }
  const warehouse='Main warehouse',jeddah='Jeddah warehouse';
  act(owner,{type:'settings',kind:'warehouses',name:jeddah});
  for(const [city,region,code] of [['Riyadh','Central','R001'],['Jeddah','Western','R002'],['Dammam','Eastern','R003']]){
    act(owner,{type:'settings',kind:'reps',name:'Demo · '+city+' representative',region,city,code,phone:'0500000'+code.slice(1)});
  }
  const [riyadhRep,jeddahRep,dammamRep]=state.reps;
  const rows=Array.from({length:12},(_,index)=>({
    tid:'DEMO-'+(10001+index),serial:(index%3===2?'NL910-':'NL950-')+(82001+index),
    model:index%3===2?'Newland N910':'Newland N950',
  }));
  act(finance2,{type:'intake',rows,scans:rows.map(row=>row.serial),bank:'SNB',warehouse,condition,
    bankReference:'DEMO-SNB-01',receivedOn:today,note:'Sample bank delivery'});
  approveLatest(finance1);
  for(const [rep,tids] of [[riyadhRep,[10008,10011]],[jeddahRep,[10007,10010]],[dammamRep,[10004]]] as const){
    move(finance1,'assign',[...tids],'Sample custody receipt',{rep:rep.id});
    approveLatest(finance2);
  }
  move(operations,'maintenance',[10010],'Sample service request',{dueDate:today});
  move(finance1,'terminate',[10001],'DEMO-SNB-RETURN-01');
  approveLatest(finance2);
  move(operations,'destroyed',[10012],'DEMO-DAMAGE-01',{evidence:{received:true}});
  approveLatest(finance1);

  // Each example starts before its first decision. Choosing a demo role never
  // dispatches an approval, changes custody or reseeds these records.
  move(finance2,'terminate',[10006],'DEMO-SNB-RETURN-02');
  move(operations,'stolen',[10011],'DEMO-INCIDENT-01',{evidence:{policeReport:'DEMO-POLICE-M7'}});
  move(operations,'warehouse',[10007],'DEMO-WH-01',{warehouse:jeddah});
  act(operations,{type:'requestAllocation',rep:riyadhRep.id,bank:'SNB',count:1});
  return state;
}
