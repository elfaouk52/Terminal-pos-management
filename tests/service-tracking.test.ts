import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand,emptyState,isMaintenanceOverdue} from '../src/engine';
import {deviceManager as maker,operationsManager as reviewer,applyConfirmed} from './helpers';
const condition={charger:true,screen:'Good',damage:''};
const intake={type:'intake',bank:'SNB',warehouse:'Main warehouse',condition,rows:[{tid:'009',serial:'new9',model:'N950'}]};
test('register-and-send acts once after approval and records maintenance follow-up',()=>{
 const request={...intake,action:'maintenance',dueDate:'2026-12-01',note:'Case M'};
 const pending=applyCommand(emptyState(),request,'',maker);
 assert.equal(pending.devices.length,0);
 const s=applyCommand(pending,{type:'approve',requestId:pending.requests![0].id},'',reviewer);
 const device=s.devices[0];
 assert.equal(device.status,'maintenance');assert.equal(device.service?.sentAt,device.updated);
 assert.equal(isMaintenanceOverdue(device,'2026-12-01'),false);assert.equal(isMaintenanceOverdue(device,'2026-12-02'),true);
 assert.match(s.events[0].action,/Bank intake.*maintenance/);
 const action={type:'action',ids:[device.id],condition,note:'Workshop refused repair'};
 const failed=applyConfirmed(s,{...action,action:'repairFailed',receipts:{[device.id]:{work:'Part unavailable',operating:'faulty',costSar:null}}});
 assert.equal(failed.devices[0].status,'maintenance');assert.equal(failed.devices[0].service?.status,'unrepaired');
 const updated=applyConfirmed(failed,{...action,action:'inspect',dueDate:'2026-12-10',note:'New pickup date'});
 assert.equal(updated.devices[0].service?.status,'unrepaired');assert.equal(updated.devices[0].service?.dueDate,'2026-12-10');
 const repaired=applyConfirmed(updated,{...action,action:'repair',receipts:{[device.id]:{work:'New screen',operating:'working',costSar:0}},warehouse:'Main warehouse',note:'Fixed'});
 assert.equal(repaired.devices[0].service?.status,'repaired');assert.equal(repaired.devices[0].status,'warehouse');
 assert.equal(isMaintenanceOverdue(repaired.devices[0],'2027-01-01'),false);
});
test('composite intake supports partial approval; registration and destination commit together',()=>{
 const start=applyConfirmed(emptyState(),{type:'settings',kind:'reps',name:'Rep',code:'REP',phone:'0500000000',region:'Central',city:'Riyadh'});
 const c={...intake,rows:[...intake.rows,{tid:'010',serial:'n10',model:'N950'}],action:'assign',rep:start.reps[0].id,note:'Receipt A'};
 const pending=applyCommand(start,c,'',maker);
 const r=pending.requests![0];const approved=applyCommand(pending,{type:'approve',requestId:r.id,deviceIds:[r.changes[0].after.id]},'',reviewer);
 const rejected=applyCommand(approved,{type:'reject',requestId:r.id,reason:'Not received'},'',reviewer);
 assert.equal(rejected.devices.length,1);assert.equal(rejected.devices[0].rep,start.reps[0].id);
 assert.throws(()=>applyCommand(start,{...c,rep:'unknown'},'',maker),/representative/);
 assert.throws(()=>applyCommand(start,{...c,action:'maintenance',dueDate:'2026-02-30'},'',maker),/return date/);
});

test('service receipts are per device and per visit; an invalid batch changes no stock',()=>{
 const s=applyConfirmed(emptyState(),{...intake,rows:[...intake.rows,{tid:'010',serial:'new10',model:'N910'}],action:'maintenance',note:'Ticket'});
 const [a,b]=s.devices.map(d=>d.id);
 const cmd={type:'action',action:'repair',ids:[a,b],warehouse:'Main warehouse',note:'REP-1',condition,
   receipts:{[a]:{work:'Connector replaced',operating:'working',costSar:0},[b]:{work:'Awaiting parts',operating:'faulty',costSar:null}}};
 for(const value of [-5,1.256,'',Infinity]){
   assert.throws(()=>applyConfirmed(s,{...cmd,receipts:{...cmd.receipts,[b]:{...cmd.receipts[b],costSar:value}}}),/cost/);
 }
 assert.deepEqual(s.devices.map(d=>d.status),['maintenance','maintenance']);
 const returned=applyConfirmed(s,cmd);
 assert.equal(returned.devices[0].service?.receipt?.costSar,0);
 assert.equal(returned.devices[1].service?.receipt?.costSar,null);
 const again=applyConfirmed(returned,{type:'action',ids:[a],action:'maintenance',condition,note:'Ticket 2'});
 assert.equal(again.devices[0].service?.receipt,undefined);
 assert.equal(again.events.find(e=>e.device===a&&e.phase==='approved'&&e.action.endsWith('Receive from maintenance'))?.after.service?.receipt?.work,'Connector replaced');
});
