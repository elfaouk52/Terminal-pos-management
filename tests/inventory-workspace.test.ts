import {stockHistory} from '../src/stock-history';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {emptyState,type CustodyRequest,type Device,type Event,type State} from '../src/engine';
import {actionDateRange} from '../src/last-action-date';
import {
  eligibleDeviceMovement,filterInventory,filterMovementRegister,inventoryGroups,inventoryIndex,movementAnalysis,movementType,stockSummary,
} from '../src/inventory-model';
import WorkspaceHome from '../src/workspace-home';
import WorkspaceShell from '../src/workspace-shell';
import {Notifications} from '../src/workflow-requests';
import InventoryAnalytics from '../src/inventory-analytics';

const at='2026-11-28T17:00:00Z';
const base:Device={id:'1',tid:'0001',serial:'00001',model:'N950',bank:'SNB',warehouse:'Central store',rep:'',status:'warehouse',
  condition:{charger:true,screen:'Good',damage:''},archived:false,created:at,updated:at,serials:['00001']};
const device=(id:string,patch:Partial<Device>={}):Device=>({...base,id,tid:'000'+id,serial:'0000'+id,serials:['0000'+id],...patch});
const move=(id:string,before:Device|null,after:Device,patch:Partial<Event>={}):Event=>({
  id,at,batch:'batch',actor:'Finance',device:after.id,tid:after.tid,action:'Allocate device',note:'',before,after,...patch,
});
const req=(id:string,bankIntake:boolean,changes:CustodyRequest['changes']):CustodyRequest=>({
  id,code:'POS-00000'+id,at,actor:'Finance',actorId:'finance',role:'FinanceOfficer',status:'pending',
  command:bankIntake?{type:'intake'}:{type:'action',action:'assign'},changes,
});

function sample():State{
  const assigned=device('3',{status:'assigned',warehouse:'',rep:'east-person',condition:{charger:false,screen:'Broken',damage:''},serials:['OLD-00003','00003']});
  const otherBank=device('4',{status:'maintenance',bank:'Al Rajhi',warehouse:'',service:{status:'open',dueDate:'2026-11-01'}});
  const returned=device('5',{status:'terminated',warehouse:'',condition:{charger:false,screen:'Cracked',damage:''}});
  const archived=device('6',{archived:true});
  const reserved=device('2');
  return {...emptyState(),devices:[device('1'),reserved,assigned,otherBank,returned,archived],
    reps:[
      {id:'east-person',name:'Ahmed',code:'E-019',region:'Eastern',city:'Dammam'},
      {id:'same-name',name:'Ahmed',code:'C-019',region:'Central',city:'Riyadh'},
    ],
    requests:[
      req('1',true,[{before:null,after:device('7')}]),
      req('2',false,[{before:reserved,after:{...reserved,status:'assigned',rep:'east-person'}}]),
    ],
  };
}

test('confirmed balances exclude proposed and archived records and distinguish held, available and returned units',()=>{
  const state=sample(), index=inventoryIndex(state);
  assert.equal(index.proposedIntakes,1);
  assert.equal(index.pendingByDevice.size,1);
  assert.equal(index.latestApproval.get('2'),'pending');
  assert.deepEqual(stockSummary(state.devices,index,'2026-11-28'),{
    status:{warehouse:2,assigned:1,maintenance:1,terminated:1,stopped:0,other:0},
    inCustody:4,available:1,reserved:1,chargers:3,missingChargers:1,damaged:1,overdue:1,
  });
  assert.deepEqual(filterInventory(state.devices,index,{flag:'available'}).map(row=>row.id),['1']);
  assert.deepEqual(filterInventory(state.devices,index,{flag:'reserved'}).map(row=>row.id),['2']);
  assert.deepEqual(filterInventory(state.devices,index,{flag:'bankEligible'}).map(row=>row.id),['1','3','4']);
  assert.deepEqual(filterInventory(state.devices,index,{archived:true}).map(row=>row.id),['6']);
});

test('analytics group totals drill down to the same stock and representative filters use ID and current location',()=>{
  const state=sample(), index=inventoryIndex(state);
  const rows=filterInventory(state.devices,index,{scope:{bank:'SNB'}});
  const breakdown=inventoryGroups(rows,index,'rep');
  const assigned=breakdown.find(row=>row.value==='east-person');
  assert.equal(assigned?.inCustody,1);
  assert.equal(breakdown.reduce((count,row)=>count+row.inCustody,0),stockSummary(rows,index).inCustody);
  assert.deepEqual(filterInventory(state.devices,index,{scope:{region:'Eastern',city:'Dammam',rep:'east-person'},status:'assigned'})
    .map(row=>row.id),['3']);
  assert.deepEqual(filterInventory(state.devices,index,{scope:{rep:'same-name'}}),[]);
  for(const search of ['old-00003','E-019','00003']){
    assert.deepEqual(filterInventory(state.devices,index,{query:search}).map(row=>row.id),['3']);
  }
});

test('the request link follows the most recent decision even on a request that was opened earlier',()=>{
  const state=sample();
  const item=state.devices[0];
  const newer=req('4',false,[{before:item,after:item,status:'rejected'}]);
  const earlier=req('3',false,[{before:item,after:item,status:'approved',decision:{
    at:'2026-11-28T17:30:00Z',actor:'Operations',actorId:'operations',role:'OperationsManagers',reason:'',
  }}]);
  state.requests=[{...newer,status:'rejected'},{...earlier,at:'2026-11-28T16:30:00Z',status:'approved'}];
  const index=inventoryIndex(state);
  assert.equal(index.latestRequest.get(item.id)?.code,'POS-000003');
  assert.equal(index.latestApproval.get(item.id),'approved');
});

test('activity counts each approved change once and the filtered movement register reconciles by request and Riyadh date',()=>{
  const state=sample(), warehouse=device('1');
  const assigned={...warehouse,status:'assigned',rep:'east-person',warehouse:''};
  const repaired={...warehouse,status:'maintenance',warehouse:''};
  const request=state.requests[1].id;
  const approved=move('approved',warehouse,assigned,{requestId:request,phase:'approved'});
  const legacy=move('old',repaired,warehouse,{action:'Receive from maintenance'});
  state.events=[
    move('proposal',warehouse,assigned,{requestId:request,phase:'requested'}),
    move('rejected',warehouse,assigned,{requestId:request,phase:'rejected'}),
    approved,legacy,
    move('ack',assigned,assigned,{relatedEvent:'old'}),
    move('profile',assigned,assigned,{repAfter:state.reps[0]}),
    move('older',null,warehouse,{at:'2026-11-01T17:00:00Z'}),
  ];
  const range=actionDateRange('custom','2026-11-28T19:00','2026-11-28T20:00',0);
  assert.deepEqual(movementAnalysis(state.events,range).map(row=>row.id),['approved','old']);
  assert.equal(movementType(approved),'assign');
  assert.equal(movementType(legacy),'repair');
  const index=inventoryIndex(state);
  const filtered=filterMovementRegister(state,index,{date:range,bank:'SNB',confirmed:true,type:'assign',query:'POS-000002'});
  assert.deepEqual(filtered.map(row=>row.id),['approved']);
  assert.equal(filterMovementRegister(state,index,{request}).length,3);
});

test('selection only exposes legal custody transitions for the whole group',()=>{
  const state=sample();
  const [warehouse,,assigned,maintenance,returned,archived]=state.devices;
  assert.equal(eligibleDeviceMovement(warehouse,'assign'),true);
  assert.equal(eligibleDeviceMovement(assigned,'assign'),false);
  assert.equal(eligibleDeviceMovement(assigned,'warehouse'),true);
  assert.equal(eligibleDeviceMovement(maintenance,'repair'),true);
  assert.equal(eligibleDeviceMovement(maintenance,'warehouse'),false);
  assert.equal(eligibleDeviceMovement(returned,'terminate'),false);
  assert.equal(eligibleDeviceMovement(archived,'restore'),true);
});

test('the control center and reports render active stock, queue links and a scoped analytical total',()=>{
  const state=sample(),index=inventoryIndex(state);
  const noop=()=>{};
  const home=renderToStaticMarkup(React.createElement(WorkspaceHome,{state,index,stock:stockSummary(state.devices,index),
    queue:state.requests,pending:state.requests,canReceive:true,location:item=>item.warehouse,receive:noop,assign:noop,
    maintenance:noop,reports:noop,allRequests:noop,openRequest:noop,openDevice:noop,register:noop,inventory:noop}));
  assert.match(home,/Available warehouse stock/);
  assert.match(home,/POS-000001/);
  assert.match(home,/Bank intake awaiting approval/);
  const reports=renderToStaticMarkup(React.createElement(InventoryAnalytics,{state,index,inventory:noop,activity:noop}));
  assert.match(reports,/Current inventory analysis/);
  assert.match(reports,/Confirmed activity by period/);
  assert.match(reports,/<tfoot>/);
});

test('standalone settings render without the workspace sidebar, which keeps its resource entry',()=>{
  const props={mobile:false,toggleMenu:()=>{},navigate:()=>{},queue:0,overdue:0,
    account:null,actions:null,children:React.createElement('p',null,'Settings content')};
  const workspace=renderToStaticMarkup(React.createElement(WorkspaceShell,{...props,page:'Workspace settings'}));
  const settings=renderToStaticMarkup(React.createElement(WorkspaceShell,{...props,page:'Settings',onBack:()=>{}}));
  assert.match(workspace,/workspace-navigation/);
  assert.match(workspace,/Workspace settings/);
  assert.doesNotMatch(settings,/workspace-navigation/);
  assert.match(settings,/Back to workspace/);
});

test('notification count is rendered while the request dropdown is closed',()=>{
  const html=renderToStaticMarkup(React.createElement(Notifications,{
    state:emptyState(),identity:null,unread:3,busy:false,onOpen:async()=>{},onRead:async()=>{},
  }));
  assert.match(html,/aria-label="Notifications \(3\)"/);
  assert.match(html,/aria-expanded="false"/);
  assert.match(html,/class="header-unread">3</);
  assert.doesNotMatch(html,/notification-popover/);
});

test('seven-day balances rewind confirmed events and keep days before intake unknown',()=>{
 const state=sample(),device=state.devices[0];
 const before={...device,status:'warehouse',archived:false};
 const after={...before,status:'assigned'};
 state.devices=[after];state.requests=[];
 const event={...state.events[0],phase:'approved' as const,device:device.id};
 state.events=[{...event,at:'2026-11-30T12:00:00Z',before,after},
   {...event,at:'2026-11-27T12:00:00Z',before:null,after:before}];
 const days=stockHistory(state,Date.parse('2026-11-30T18:00:00Z'));
 assert.equal(days.length,7);assert.equal(days[2],null);
 assert.equal(days[3].warehouse,1);assert.equal(days[5].assigned,0);assert.equal(days[6].assigned,1);
});
