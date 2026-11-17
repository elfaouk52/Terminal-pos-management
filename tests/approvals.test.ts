import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand,emptyState,Identity} from '../src/engine';
import {handleState,initialDocument} from '../server/core';
const dm:Identity={id:'device-manager',name:'Device manager',role:'DeviceManagers'};
const om:Identity={id:'operations-manager',name:'Operations manager',role:'OperationsManagers'};
const condition={charger:true,screen:'Good',damage:''};
const intake={type:'intake',bank:'SNB',warehouse:'Main warehouse',rows:[{tid:'001',serial:'S1',model:'N950'}],condition};
const run=(s:any,c:any,i=dm)=>applyCommand(s,c,i.name,i);
const rep={type:'settings',kind:'reps',name:'Omar',code:'001',phone:'0501234567',region:'Central',city:'Riyadh'};
test('custody cannot transfer to another representative without warehouse return',()=>{
 let s=run(emptyState(),intake);s=run(s,rep);s=run(s,{...rep,name:'Ali',code:'002'});
 const move=(action:string,extra:any={})=>({type:'action',action,ids:[s.devices[0].id],condition,note:'Receipt',...extra});
 s=run(s,move('assign',{rep:s.reps[0].id}));const before=JSON.stringify(s);
 assert.throws(()=>run(s,move('assign',{rep:s.reps[1].id})),/Return the device/);assert.equal(JSON.stringify(s),before);
 s=run(s,move('warehouse',{warehouse:'Main warehouse'}));s=run(s,move('assign',{rep:s.reps[1].id}));
 assert.equal(s.devices[0].rep,s.reps[1].id);assert.equal(s.events.length,4);assert.equal(s.events.filter(e=>e.approval?.status==='pending').length,4);
});
test('only distinct user with opposite role approves; original event snapshots remain and audit is appended',()=>{
 for(const [maker,checker] of [[dm,om],[om,dm]]){
 const s=run(emptyState(),intake,maker),event=s.events[0],command={type:'approve',eventId:event.id};
 assert.throws(()=>run(s,command,maker),/own operation/);
 assert.throws(()=>run(s,command,{...checker,role:maker.role}),/other manager role/);
 assert.throws(()=>run(s,command,{...checker,id:maker.id}),/own operation/);
 const approved=run(s,command,checker);assert.equal(approved.events[1].approval?.approvedBy,checker.id);
 assert.equal(approved.events[0].relatedEvent,event.id);assert.deepEqual(approved.devices,s.devices);
 assert.deepEqual(approved.events[1].after,event.after);assert.equal(s.events[0].approval?.status,'pending');
 assert.throws(()=>run(approved,command,checker),/Already approved/);
 }
});
test('representative fields are required and codes unique',()=>{
 const s=run(emptyState(),rep);assert.equal(s.reps[0].phone,'0501234567');assert.equal(s.reps[0].code,'001');
 assert.throws(()=>run(s,{...rep,name:'Ali'}),/code already/);
 for(const field of ['code','phone','city'])assert.throws(()=>run(emptyState(),{...rep,[field]:''}),/required/);
});
const event=(groups:string,sub:string,command?:any,revision=0)=>({requestContext:{http:{method:command?'POST':'GET'},authorizer:{jwt:{claims:{sub,username:sub,token_use:'access','cognito:groups':groups}}}},body:JSON.stringify({revision,command})});
test('API ignores forged manager identity; admin cannot bypass two-role control',async()=>{
 let document=initialDocument();const store={read:async()=>({document}),write:async(d:any)=>{document=d}};
 assert.equal((await handleState(event('Admins','admin',{...intake,identity:dm,role:'DeviceManagers'}),store)).statusCode,400);
 assert.equal((await handleState(event('DeviceManagers,OperationsManagers','dual',intake),store)).statusCode,403);
 assert.equal((await handleState(event('DeviceManagers','dm',intake),store)).statusCode,200);
 const id=document.state.events[0].id;
 assert.equal((await handleState(event('Viewers','v',{type:'approve',eventId:id},1),store)).statusCode,403);
 assert.equal((await handleState(event('DeviceManagers','other',{type:'approve',eventId:id},1),store)).statusCode,400);
 assert.equal((await handleState(event('OperationsManagers','om',{type:'approve',eventId:id},1),store)).statusCode,200);
 assert.equal(document.state.events[1].approval?.approvedBy,'om');
});
test('existing stored records without approvals remain readable',()=>{
 const s=run(emptyState(),intake);delete s.events[0].approval;
 const updated=run(s,{type:'action',action:'maintenance',ids:[s.devices[0].id],condition,note:'Repair'});
 assert.equal(updated.events[1].approval,undefined);assert.equal(updated.events[0].approval?.status,'pending');
});
