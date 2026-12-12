import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {handleState,initialDocument} from '../server/core';
import {ownerEmail,type DirectoryProvider} from '../server/directory';
import {applyCommand,emptyState,type Identity,type State} from '../src/engine';
import WorkflowRequests,{RejectedBankIntakes} from '../src/workflow-requests';
import {batchTotals,visibleNotices} from '../src/workflow-rules';

const lead:Identity={id:'lead',name:'Finance Lead',role:'FinanceLead'};
const officer:Identity={id:'officer',name:'Finance Officer',role:'FinanceOfficer'};
const operations:Identity={id:'operations',name:'Operations 1',role:'OperationsManagers'};
const operations2:Identity={id:'operations-2',name:'Operations 2',role:'OperationsManagers'};
const owner:Identity={id:'owner',name:'Administrator',role:'Owner'};
const legacy:Identity={id:'legacy',name:'Legacy manager',role:'DeviceManagers'};
const good={charger:true,screen:'Good',damage:''};
const noCharger={...good,charger:false};
const rep={id:'representative',name:'Representative A',region:'Central'};
const bankRows=[{tid:'001',serial:'00001',model:'N950'},{tid:'002',serial:'00002',model:'N910'}];
const intake={type:'intake',rows:bankRows,scans:bankRows.map(row=>row.serial),bank:'SNB',warehouse:'Main warehouse',condition:good,conditions:{'00002':noCharger}};
const state=():State=>({...emptyState(),roleWorkflow:true,reps:[rep]});
const act=(s:State,command:any,actor:Identity)=>applyCommand(s,command,actor.name,actor);
const current=(s:State)=>s.requests![0];
const approve=(s:State,actor=lead)=>act(s,{type:'approve',requestId:current(s).id},actor);
const reject=(s:State,actor=lead)=>act(s,{type:'reject',requestId:current(s).id,reason:'Discrepancy'},actor);
const stock=()=>approve(act(state(),intake,officer));

test('bank receipt generates one coded batch and preserves independent charger counts before and after approval',()=>{
  for(const actor of [operations,owner,legacy])assert.throws(()=>act(state(),intake,actor),/role cannot/);
  let s=act(state(),intake,officer);
  const request=current(s);
  assert.equal(request.code,'REQ1');
  assert.equal(s.devices.length,0);
  const totals=batchTotals(request.changes.map(change=>change.after));
  assert.equal(totals.devices,2);
  assert.equal(totals.chargers,1);
  assert.equal(totals.groups.find(group=>group.model==='N910')?.chargers,0);
  assert.deepEqual(visibleNotices(s,lead).map(n=>n.kind),['bankReview']);
  assert.equal(visibleNotices(s,operations).length,0);
  assert.throws(()=>approve(s,operations),/designated approver/);
  assert.throws(()=>approve(s,officer),/own request/);
  assert.throws(()=>act(s,{type:'approve',requestId:request.id,deviceIds:[request.changes[0].after.id]},lead),/complete bank batch/);
  s=approve(s);
  assert.equal(s.devices.length,2);
  assert.ok(s.devices.every(device=>device.status==='warehouse'&&device.created===current(s).decision.at));
  assert.deepEqual(visibleNotices(s,operations).map(n=>n.kind),['bankReceived']);
  s=act(s,{type:'readNotice',noticeId:visibleNotices(s,operations)[0].id},operations);
  assert.deepEqual(visibleNotices(s,operations2)[0].readBy,[operations.id]);
});

test('rejected receipt is filed under Trash with its code and serials, and corrected identifiers can be submitted again',()=>{
  const s=reject(act(state(),intake,officer));
  assert.equal(s.devices.length,0);
  assert.equal(visibleNotices(s,operations).length,0);
  assert.ok(s.events.some(event=>event.phase==='rejected'&&event.tid==='001'));
  const html=renderToStaticMarkup(React.createElement(RejectedBankIntakes,{requests:s.requests,open:()=>{}}));
  assert.match(html,/REQ1/);
  assert.match(html,/00002/);
  assert.match(html,/Discrepancy/);
  assert.equal(current(act(s,intake,officer)).code,'REQ2');
});

test('bank return rejection leaves the devices untouched and approval preserves the actual charger count',()=>{
  let s=stock();
  const request={type:'action',action:'terminate',ids:s.devices.map(device=>device.id),condition:good,note:'Return note'};
  const original=structuredClone(s.devices);
  assert.throws(()=>act(s,request,operations),/role cannot/);
  s=reject(act(s,request,officer));
  assert.deepEqual(s.devices,original);
  assert.equal(visibleNotices(s,operations).length,1);
  s=approve(act(s,request,officer));
  assert.ok(s.devices.every(device=>device.status==='terminated'));
  assert.equal(batchTotals(s.devices).chargers,1);
  assert.equal(visibleNotices(s,operations2)[0].kind,'bankReturned');
});

function reviewedAllocation(){
  let s=stock();
  const movement={type:'action',action:'assign',ids:s.devices.map(device=>device.id),rep:rep.id,condition:good,note:'Handover'};
  assert.throws(()=>act(s,movement,operations),/role cannot/);
  s=act(s,{type:'requestAllocation',rep:rep.id,count:2,bank:'SNB'},operations);
  const requestId=current(s).id;
  const open={type:'openAllocation',requestId};
  assert.throws(()=>act(s,open,operations),/different Finance/);
  s=act(s,open,lead);
  assert.equal(current(s).allocation.stage,'preparing');
  assert.throws(()=>act(s,{type:'submitAllocation',requestId,commands:[{...movement,ids:[s.devices[0].id]}]},lead),/exact quantity/);
  const draft={type:'submitAllocation',requestId,commands:[movement]};
  s=act(s,draft,lead);
  assert.ok(s.devices.every(device=>device.status==='warehouse'));
  assert.equal(current(s).allocation.stage,'operations');
  return {s,requestId,draft};
}

test('Operations requests a bank-specific allocation and verifies every serial after one Finance officer prepares the batch',()=>{
  let {s,requestId}=reviewedAllocation();
  assert.equal(visibleNotices(s,operations)[0].kind,'allocationReady');
  assert.equal(visibleNotices(s,operations2)[0].kind,'allocationReady');
  assert.throws(()=>approve(s,operations2),/designated approver/);
  const finalize={type:'confirmAllocation',requestId,scans:['00001'],excluded:[]};
  assert.throws(()=>act(s,finalize,operations2),/unmatched/);
  assert.throws(()=>act(s,{...finalize,scans:['00001','00002','other']},operations2),/unmatched/);
  assert.throws(()=>act(s,{...finalize,excluded:['00002'],reason:'Missing'},operations2),/unmatched/);
  s=act(s,{...finalize,scans:['00001','00002']},operations);
  assert.ok(s.devices.every(d=>d.rep===rep.id));
  assert.equal(current(s).status,'approved');
  assert.throws(()=>act(s,finalize,operations2),/no longer open/);
});

test('full Operations rejection releases the reservation and returns the same request to Finance with its note',()=>{
  let {s,requestId,draft}=reviewedAllocation();
  const code=current(s).code;
  s=act(s,{type:'returnAllocation',requestId,reason:'Check serial label'},operations);
  assert.equal(current(s).allocation.stage,'revision');
  assert.equal(current(s).allocation.history.at(-1).reason,'Check serial label');
  assert.ok(s.devices.every(device=>device.status==='warehouse'));
  assert.ok(s.events.some(event=>event.phase==='rejected'&&event.requestId===requestId));
  s=act(s,draft,officer);
  assert.equal(current(s).id,requestId);
  assert.equal(current(s).code,code);
  s=act(s,{type:'confirmAllocation',requestId,scans:['00001','00002'],excluded:[]},operations2);
  assert.ok(s.devices.every(device=>device.rep===rep.id));
});

test('unknown serial registration and allocation stay proposed until the Operations scan',()=>{
  let s=act(stock(),{type:'requestAllocation',rep:rep.id,count:2,bank:'SNB'},operations);
  const requestId=current(s).id;
  s=act(s,{type:'openAllocation',requestId},officer);
  const device=s.devices[0];
  const newDevice={tid:'0003',serial:'00003',model:'N910'};
  s=act(s,{type:'submitAllocation',requestId,commands:[
    {...intake,rows:[newDevice],action:'assign',rep:rep.id,note:'Handover'},
    {type:'action',action:'assign',ids:[device.id],rep:rep.id,condition:device.condition,note:'Handover'},
  ]},officer);
  assert.equal(s.devices.length,2);
  s=act(s,{type:'confirmAllocation',requestId,scans:[device.serial,'00003'],excluded:[]},operations);
  assert.equal(s.devices.length,3);
  assert.equal(s.devices.find(item=>item.tid==='0003').rep,rep.id);
});

test('approvals render one coded row for a bank batch, then show its serials and decision control',()=>{
  const s=act(state(),intake,officer);
  const r=current(s);
  const render=(open:string)=>renderToStaticMarkup(React.createElement(WorkflowRequests,{state:s,identity:lead,requests:[r],
    filter:'pending',open,select:()=>{},busy:false,save:async()=>true,prepare:()=>{},viewDevice:()=>{},location:device=>device.warehouse}));
  const list=render('');
  assert.equal((list.match(/<tbody><tr/g)||[]).length,1);
  assert.equal((list.match(/REQ1/g)||[]).length,1);
  assert.doesNotMatch(list,/00001<\/td>/);
  const details=render(r.id);
  assert.match(details,/00001<\/td>/);
  assert.match(details,/00002<\/td>/);
  assert.match(details,/Approve bank batch/);
});

test('only owner can activate configured roles and each Operations account has a private read status',async()=>{
  let document:any={...initialDocument(),users:[lead,officer,operations,operations2,legacy].map(i=>({
    sub:i.id,name:i.name,role:i.role,email:i.id+'@example.com',
  }))};
  const provider:DirectoryProvider={
    lookup:async email=>email===ownerEmail?{sub:owner.id,email,verified:true,status:'CONFIRMED'}:null,
    create:async()=>{throw Error('Unexpected directory creation');},invite:async()=>{},
  };
  const store={read:async()=>({document:structuredClone(document)}),write:async next=>{document=next;}};
  async function call(id:string,command?:any,notifications=false){
    const result=await handleState({requestContext:{http:{method:command?'POST':'GET'},
      authorizer:{jwt:{claims:{sub:id,token_use:'access','cognito:groups':'Admins'}}}},
      queryStringParameters:notifications?{view:'notifications'}:undefined,
      body:JSON.stringify({revision:document.revision,command}),
    },store,provider);
    return {status:result.statusCode,...JSON.parse(result.body)};
  }
  const financeSession=await call(lead.id);
  assert.equal(financeSession.state.roleWorkflow,true);
  assert.equal(financeSession.identity.role,'FinanceLead');
  assert.equal((await call(lead.id,{type:'activateRoleWorkflow'})).status,403);
  assert.equal((await call(owner.id,{type:'activateRoleWorkflow'})).status,200);
  assert.equal((await call(legacy.id)).status,403);
  assert.equal((await call(officer.id,intake)).status,200);
  assert.equal((await call(operations.id)).state.notices.length,0);
  assert.equal((await call(lead.id,undefined,true)).unread,1);
  assert.equal((await call(lead.id,{type:'approve',requestId:current(document.state).id})).status,200);
  const received=(await call(operations.id)).state.notices[0];
  assert.equal(received.kind,'bankReceived');
  assert.equal((await call(owner.id,undefined,true)).unread,2);
  assert.equal((await call(owner.id,{type:'readNotice',noticeId:received.id})).status,200);
  assert.equal((await call(owner.id,undefined,true)).unread,1);
  assert.equal((await call(operations.id,undefined,true)).unread,1);
  assert.equal((await call(lead.id,{type:'readNotice',noticeId:received.id})).status,400);
  assert.equal((await call(operations.id,{type:'readNotice',noticeId:received.id})).status,200);
  assert.equal((await call(operations.id,undefined,true)).unread,0);
  assert.equal((await call(operations2.id,undefined,true)).unread,1);
  assert.deepEqual((await call(operations2.id)).state.notices[0].readBy,[]);
});

test('either Finance officer can submit, with exact serial matching and an independent approver',()=>{
  for(const scans of [[],['00001','extra'],['00002','00002']]){
    assert.throws(()=>act(state(),{...intake,scans},lead),/unmatched/);
  }
  assert.throws(()=>act(state(),intake,{...lead,permissions:[]}),/disabled/);
  const s=act(state(),intake,lead);
  assert.deepEqual(visibleNotices(s,officer).map(n=>n.kind),['bankReview']);
  assert.equal(approve(s,officer).devices.length,2);
});

test('a legacy second Finance rejection closes the allocation in deleted actions without changing custody',()=>{
  let s=act(stock(),{type:'requestAllocation',rep:rep.id,count:2,bank:'SNB'},operations);
  const requestId=current(s).id;
  s=act(s,{type:'openAllocation',requestId},officer);
  s=act(s,{type:'submitAllocation',requestId,commands:[{type:'action',action:'assign',rep:rep.id,
    ids:s.devices.map(d=>d.id),note:'Receipt',condition:good}]},officer);
  current(s).allocation.stage='financeCheck';
  current(s).allocation.reviewRole='FinanceLead';
  s=act(s,{type:'declinePreparedAllocation',requestId,reason:'Wrong devices'},lead);
  assert.equal(current(s).status,'rejected');
  assert.ok(s.devices.every(device=>device.status==='warehouse'));
  const html=renderToStaticMarkup(React.createElement(RejectedBankIntakes,{requests:s.requests,open:()=>{}}));
  assert.match(html,/REQ2/);
  assert.match(html,/Wrong devices/);
});

test('Operations may explicitly approve without scans only with a recorded reason',()=>{
  const {s,requestId}=reviewedAllocation();
  const command={type:'confirmAllocation',requestId,scans:[],excluded:[],skipVerification:true};
  assert.throws(()=>act(s,command,operations),/reason to approve/);
  assert.throws(()=>act(s,{...command,reason:'Reviewed delivery receipt'},officer),/Operations/);
  const after=act(s,{...command,reason:'Reviewed delivery receipt'},operations);
  assert.ok(after.devices.every(device=>device.status==='assigned'&&device.rep===rep.id));
  assert.match(current(after).decision.reason,/Approved without serial verification · Reviewed delivery receipt/);
});

test('Operations records maintenance dispatch and receipt directly while retaining representative custody',()=>{
  const {s,requestId}=reviewedAllocation();
  const assigned=act(s,{type:'confirmAllocation',requestId,scans:['00001','00002'],excluded:[]},operations);
  const id=assigned.devices[0].id;
  const dispatch={type:'action',action:'maintenance',ids:[id],note:'Repair ticket',dueDate:'2027-01-10',condition:good};
  assert.throws(()=>act(assigned,dispatch,lead),/role cannot/);
  assert.throws(()=>act(assigned,dispatch,{...operations,permissions:[]}),/disabled/);
  const servicing=act(assigned,dispatch,operations);
  assert.equal(servicing.devices[0].status,'maintenance');
  assert.equal(servicing.devices[0].rep,rep.id);
  assert.equal(current(servicing).status,'approved');
  assert.equal(servicing.notices.length,assigned.notices.length);
  const receipts={[id]:{work:'Replaced board',operating:'working',costSar:75.25}};
  assert.throws(()=>act(servicing,{...dispatch,action:'repair'},operations2),/repair result/);
  assert.throws(()=>act(servicing,{...dispatch,receipts,action:'repair',serial:'replacement'},operations2),/owner identity correction/);
  const received=act(servicing,{...dispatch,receipts,action:'repair'},operations2);
  assert.deepEqual(received.events[0].after.service.receipt,receipts[id]);
  assert.equal(received.devices[0].status,'assigned');
  assert.equal(received.devices[0].rep,rep.id);
  assert.equal(received.devices[0].warehouse,'');
  assert.equal(received.devices[0].serial,assigned.devices[0].serial);
  assert.equal(received.devices[0].tid,assigned.devices[0].tid);
  assert.equal(received.events[0].actorId,operations2.id);
  assert.equal(received.events[0].phase,'approved');
  assert.equal(received.notices.length,assigned.notices.length);
  // Older maintenance rows had no custody fields; recover the origin from their dispatch audit.
  const legacy=structuredClone(servicing);
  legacy.devices[0].rep='';
  assert.equal(act(legacy,{...dispatch,receipts,action:'repair'},operations2).devices[0].rep,rep.id);
});

for(const action of ['warehouse','terminate'] as const){
  test('representative custody ends only on approval of '+action+' return',()=>{
    const {s,requestId}=reviewedAllocation();
    const assigned=act(s,{type:'confirmAllocation',requestId,scans:['00001','00002'],excluded:[]},operations);
    const [returned,retained]=assigned.devices;
    const pending=act(assigned,{type:'action',action,ids:[returned.id],warehouse:'Main warehouse',
      condition:good,note:'Return receipt'},action==='warehouse'?operations:officer);
    for(const unchanged of [pending,reject(pending)]){
      assert.deepEqual(unchanged.devices,assigned.devices);
    }
    const confirmed=approve(pending);
    const device=confirmed.devices.find(item=>item.id===returned.id)!;
    assert.equal(device.rep,'');
    assert.equal(device.status,action==='warehouse'?'warehouse':'terminated');
    assert.equal(device.warehouse,action==='warehouse'?'Main warehouse':'');
    assert.deepEqual(confirmed.devices.find(item=>item.id===retained.id),retained);
    const movement=confirmed.events[0];
    assert.equal(movement.phase,'approved');
    assert.equal(movement.before?.rep,rep.id);
    assert.equal(movement.after?.rep,'');
  });
}

for(const [sender,peer] of [[lead,officer],[officer,lead]]){
 test(sender.role+' hands over warehouse stock only after peer approval',()=>{
  const inventory=stock(),id=inventory.devices[0].id;
  const pending=act(inventory,{type:'action',action:'assign',rep:rep.id,ids:[id],condition:good,note:'Delivery'},sender);
  const request=current(pending);
  assert.equal(pending.devices[0].status,'warehouse');
  assert.equal(visibleNotices(pending,peer)[0].requestId,request.id);
  assert.ok(!visibleNotices(pending,sender).some(entry=>entry.requestId===request.id));
  assert.throws(()=>approve(pending,sender),/own request/);
  assert.throws(()=>approve(pending,operations),/designated approver/);
  const confirmed=approve(pending,peer);
  assert.equal(confirmed.devices[0].rep,rep.id);
  assert.equal(visibleNotices(confirmed,operations)[0].kind,'movementApproved');
  const returns=act(confirmed,{type:'action',action:'warehouse',ids:[id],warehouse:'Main warehouse',condition:good,note:'Collected'},operations);
  for(const reviewer of [lead,officer]){
   assert.ok(visibleNotices(returns,reviewer).some(n=>n.requestId===current(returns).id));
   const declined=reject(returns,reviewer);
   assert.equal(declined.devices[0].rep,rep.id);
   assert.equal(visibleNotices(declined,operations2)[0].reason,'Discrepancy');
   const returned=approve(returns,reviewer);
   assert.equal(returned.devices[0].rep,'');
   assert.equal(returned.devices[0].warehouse,'Main warehouse');
   assert.equal(visibleNotices(returned,operations2)[0].kind,'movementApproved');
  }
 });
}

test('bank receipt date, reference and per-device conditions survive peer approval',()=>{
 const file={...intake,receivedOn:'2026-11-25',bankReference:'B-005',conditions:{'00001':{...good,charger:false,screen:'Broken'}}};
 assert.throws(()=>act(state(),{...file,receivedOn:'2026-11-31'},lead),/receipt date/);
 const pending=act(state(),file,lead),request=current(pending);
 assert.equal(pending.devices.length,0);
 const approved=act(pending,{type:'approve',requestId:request.id},officer);
 assert.equal(current(approved).command.receivedOn,'2026-11-25');
 assert.equal(current(approved).command.bankReference,'B-005');
 assert.equal(approved.devices.find(d=>d.serial==='00001').condition.screen,'Broken');
 assert.equal(approved.notices.find(n=>n.kind==='bankReview').readBy.includes(officer.id),true);
 assert.equal(approved.notices.find(n=>n.kind==='bankReceived').readBy?.includes(operations.id)??false,false);
});

test('approving a movement reconstructs identity from the confirmed device',()=>{
  const s=stock(), device=s.devices[0];
  const pending=act(s,{type:'action',action:'assign',ids:[device.id],rep:rep.id,condition:good,note:'Handover'},officer);
  Object.assign(current(pending).changes[0].after,{model:'wrong model',bank:'wrong bank',tid:'wrong tid',serial:'wrong serial'});
  const next=approve(pending);
  const moved=next.devices.find(d=>d.id===device.id)!;
  assert.deepEqual([moved.model,moved.bank,moved.tid,moved.serial],[device.model,device.bank,device.tid,device.serial]);
  assert.equal(moved.rep,rep.id);
  assert.equal(current(next).changes[0].after.model,device.model);
});
for(const [action,evidence] of [
  ['lost',{emailSent:true,emailSender:'Operations',emailAt:'2026-01-01T09:00:00+03:00'}],
  ['stolen',{policeReport:'POL-7'}],['destroyed',{received:true}],
] as const){
  test(action+' requires evidence and Finance approval before stopping a device',()=>{
    const s=stock(),d=s.devices[0], command={type:'action',action,ids:[d.id],condition:good,note:'Incident report'};
    assert.throws(()=>act(s,command,operations),/Confirm|Enter/);
    const pending=act(s,{...command,evidence},operations);
    assert.equal(pending.devices[0].status,'warehouse');
    assert.equal(reject(pending).devices[0].status,'warehouse');
    assert.throws(()=>approve(pending,operations2),/designated approver/);
    const approved=approve(pending,officer);
    assert.equal(approved.devices[0].status,action);
    assert.deepEqual([approved.devices[0].rep,approved.devices[0].warehouse],['','']);
    const move={type:'action',action:'assign',ids:[d.id],rep:rep.id,condition:good,note:'Hand over'};
    assert.throws(()=>act(approved,move,lead),/stopped/);
    const reopen={...move,action:'reopen',warehouse:'Main warehouse',note:'Owner exception after investigation'};
    assert.throws(()=>act(approved,reopen,lead),/role cannot/);
    const recovered=act(approved,reopen,owner);
    assert.equal(recovered.devices[0].status,'warehouse');
    assert.equal(current(recovered).decision.reason,reopen.note);
  });
}

test('only the owner can correct identity, with a reason, no open request, and an audit snapshot',()=>{
  const s=stock(),d=s.devices[0];
  const c={type:'correctIdentity',id:d.id,expectedUpdated:d.updated,values:{...d,model:'Confirmed model'},reason:'Verified bank delivery note'};
  assert.throws(()=>act(s,c,lead),/Only the owner/);
  assert.throws(()=>act(s,{...c,reason:''},owner),/reason/);
  assert.throws(()=>act(s,{...c,values:{...c.values,serial:s.devices[1].serial}},owner),/in use/);
  const staged=act(s,{type:'action',action:'inspect',ids:[d.id],condition:good,note:'Check screen'},officer);
  assert.throws(()=>act(staged,c,owner),/pending request/);
  const next=act(s,c,owner);
  assert.equal(next.events[0].before.model,d.model);
  assert.equal(next.events[0].after.model,'Confirmed model');
  assert.equal(next.events[0].note,c.reason);
  assert.equal(next.devices[0].status,d.status);
});

test('failed service closes the visit directly with a reason and final disposition',()=>{
 const s=stock(),d=s.devices[0], command={type:'action',ids:[d.id],action:'maintenance',condition:{...good,charger:false},note:'Ticket'};
 assert.throws(()=>act(s,command,operations),/return date/);
 const sent=act(s,{...command,dueDate:'2026-12-10'},operations);
 assert.equal(sent.devices[0].service.dispatchCondition.charger,false);
 const failure={...command,action:'repairFailed',receipts:{[d.id]:{work:'Board failure',operating:'faulty',costSar:null}},note:'Parts unavailable'};
 assert.throws(()=>act(sent,failure,operations),/disposition/);
 for(const disposition of ['outOfService','serviceDamaged']){
   const closed=act(sent,{...failure,disposition},operations);
   assert.equal(closed.devices[0].status,disposition);
   assert.ok(closed.devices[0].service.resolvedAt);
   assert.equal(current(closed).status,'approved');
   assert.equal(closed.notices?.length,sent.notices?.length);
 }
});

test('regional supervision blocks new custody without changing existing balances',()=>{
 const add={type:'settings',kind:'supervisors',name:'Supervisor',region:'Central',code:'S1'};
 assert.throws(()=>act(stock(),add,lead));
 assert.throws(()=>act(stock(),add,{...operations,permissions:[]}));
 let s=act(stock(),add,operations);
 const supervisorId=s.supervisors![0].id;
 assert.throws(()=>act(s,{...add,code:'s1'},owner),/already exists/);
 const link={type:'settings',kind:'reps',...rep,editId:rep.id,supervisorId,city:'Riyadh',code:'R1',phone:'0500000000'};
 assert.throws(()=>act(s,{...link,region:'Western'},owner),/same region/);
 s=act(s,link,owner);
 assert.throws(()=>act(s,{...add,editId:supervisorId,region:'Western'},owner),/linked/);
 const request={type:'requestAllocation',rep:rep.id,bank:'SNB',count:1};
 assert.equal(current(act(s,request,operations)).allocation?.destination?.supervisorName,'Supervisor');
 const assign=(id:string)=>({type:'action',action:'assign',ids:[id],rep:rep.id,condition:good,note:'Handover'});
 s=approve(act(s,assign(s.devices[0].id),officer));
 s=act(s,assign(s.devices[1].id),officer);
 const deactivate={type:'settings',kind:'staffActivity',personType:'supervisors',editId:supervisorId,active:false,reason:'Suspended'};
 assert.throws(()=>act(s,{...deactivate,reason:''},operations),/reason/);
 s=act(s,deactivate,operations);
 assert.equal(s.orgHistory![0].actorId,operations.id);
 assert.equal(s.devices[0].rep,rep.id);
 assert.throws(()=>approve(s),/inactive/);
 assert.throws(()=>act(s,request,operations),/inactive/);
 s=reject(s);
 s=approve(act(s,{type:'action',action:'warehouse',warehouse:'Main warehouse',ids:[s.devices[0].id],condition:good,note:'Returned'},operations));
 assert.equal(s.devices[0].rep,'');
 s=act(s,{...deactivate,active:true},owner);
 assert.equal(current(act(s,request,operations)).status,'pending');
});

test('only owner reviews archive proposals from either department',()=>{
 for(const maker of [operations,officer]){
  let s=stock();
  const archive={type:'action',action:'archive',ids:[s.devices[0].id],condition:good,note:'Duplicate entry'};
  assert.throws(()=>act(s,archive,owner));
  s=act(s,archive,maker);
  assert.equal(visibleNotices(s,owner)[0].kind,'movementReview');
  assert.throws(()=>approve(s,lead),/designated/);
  assert.equal(visibleNotices(reject(s,owner),maker)[0].reason,'Discrepancy');
  assert.ok(!s.devices[0].archived);
  assert.equal(approve(s,owner).devices[0].archived,true);
 }
});

test('TID uniqueness follows bank while serial reservations remain global',()=>{
 const other={...intake,bank:'Al Rajhi',rows:[{...bankRows[0],serial:'B111'}],scans:['B111'],conditions:{}};
 let s=act(state(),intake,officer);
 assert.throws(()=>act(s,{...other,bank:'SNB'},lead),/reserved/);
 assert.throws(()=>act(s,{...intake,bank:other.bank},lead),/reserved/);
 s=approve(act(s,other,lead),officer);
 s=act(s,{type:'approve',requestId:s.requests![1].id},lead);
 assert.equal(s.devices.filter(d=>d.tid==='001').length,2);
 assert.throws(()=>act(s,{...other,rows:[{...other.rows[0],serial:'B222'}],scans:['B222']},lead),/TID already exists/);
});

test('blocked allocation can be declined by its preparer with a recorded reason',()=>{
 let s=act(stock(),{type:'requestAllocation',rep:rep.id,bank:'SNB',count:1},operations);
 const requestId=current(s).id;
 s=act(s,{type:'openAllocation',requestId},lead);
 s=act(s,{type:'settings',kind:'staffActivity',personType:'reps',editId:rep.id,active:false,reason:'Left team'},owner);
 const decline={type:'rejectAllocationRequest',requestId,reason:'Inactive rep'};
 assert.throws(()=>act(s,decline,officer));
 assert.throws(()=>act(s,{...decline,reason:''},lead));
 const next=act(s,decline,lead);
 assert.equal(current(next).status,'rejected');
 assert.equal(visibleNotices(next,operations)[0].reason,decline.reason);
 assert.deepEqual(next.devices,s.devices);
});

test('withdrawal is private to the maker, releases the bank batch and keeps its audit',()=>{
 const s=act(state(),intake,officer);
 const withdraw={type:'withdrawRequest',requestId:current(s).id,reason:'Incorrect file'};
 for(const actor of [lead,owner,operations,{...officer,permissions:[]},{...officer,allowedPages:[]}])
  assert.throws(()=>act(s,withdraw,actor));
 assert.throws(()=>act(s,{...withdraw,reason:' '},officer));
 const next=act(s,withdraw,officer);
 assert.equal(current(next).status,'withdrawn');
 assert.equal(next.events[0].phase,'withdrawn');
 assert.equal(next.events[0].note,withdraw.reason);
 assert.deepEqual(next.devices,[]);
 assert.deepEqual(visibleNotices(next,lead).map(n=>n.kind),['withdrawn']);
 assert.throws(()=>approve(next));
 assert.throws(()=>act(next,withdraw,officer));
 assert.equal(current(act(next,intake,officer)).code,'REQ2');
});

test('withdrawal cannot reverse a partial decision or a started allocation',()=>{
 const s=stock();
 const move={type:'action',action:'assign',rep:rep.id,ids:s.devices.map(d=>d.id),condition:good,note:'Dispatch'};
 const pending=act(s,move,officer);
 const withdraw={type:'withdrawRequest',requestId:current(pending).id,reason:'Wrong rep'};
 const partial=act(pending,{type:'approve',requestId:withdraw.requestId,deviceIds:[move.ids[0]]},lead);
 assert.throws(()=>act(partial,withdraw,officer));
 const released=act(pending,withdraw,officer);
 assert.deepEqual(released.devices,s.devices);
 assert.equal(current(act(released,move,officer)).status,'pending');
 const requested=act(s,{type:'requestAllocation',rep:rep.id,bank:'SNB',count:2},operations);
 const requestId=current(requested).id;
 const withdrawn=act(requested,{...withdraw,requestId},operations);
 assert.equal(current(withdrawn).allocation?.history.at(-1)?.stage,'withdrawn');
 assert.equal(visibleNotices(withdrawn,lead)[0].deviceCount,2);
 assert.throws(()=>act(withdrawn,{type:'openAllocation',requestId},officer));
 const preparing=act(requested,{type:'openAllocation',requestId},officer);
 assert.throws(()=>act(preparing,{...withdraw,requestId},operations));
});
