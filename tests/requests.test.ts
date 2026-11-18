import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand,emptyState,Identity,State} from '../src/engine';
import {deviceManager as dm,operationsManager as om,applyConfirmed} from './helpers';
import {handleState,initialDocument} from '../server/core';
const condition={charger:true,screen:'Good',damage:''};
const intake={type:'intake',bank:'SNB',warehouse:'Main warehouse',rows:[{tid:'001',serial:'S001',model:'N950'}],condition,note:'D1'};
const run=(s:State,c:any,i:Identity=dm)=>applyCommand(s,c,'client-provided-name',i);
const decide=(s:State,type='approve',reason='',i=om)=>run(s,{type,requestId:s.requests![0].id,reason},i);
const move=(s:State,action:string,extra:any={})=>({type:'action',ids:[s.devices[0].id],action,condition,note:'R1',...extra});
function stock(){let s=applyConfirmed(emptyState(),intake);for(const [code,name] of [['1','Omar'],['2','Ali']])s=run(s,{type:'settings',kind:'reps',name,code,phone:'0500000001',region:'Central',city:'Riyadh'});return s;}
test('pending intake is separate and approval applies stable device ID once',()=>{
 const s=run(emptyState(),intake);assert.deepEqual(s.devices,[]);assert.equal(s.requests![0].status,'pending');assert.equal(s.events[0].actor,dm.name);
 const events=structuredClone(s.events);const approved=decide(s);assert.equal(approved.devices[0].id,s.requests![0].changes[0].after.id);
 assert.equal(approved.requests![0].status,'approved');assert.deepEqual(approved.events.slice(1),events);assert.deepEqual(approved.events[0].after,approved.devices[0]);
 assert.throws(()=>decide(approved),/already/);assert.deepEqual(s.devices,[]);
});
test('pending assignment, rejection and reload preserve confirmed custody',()=>{
 const s=stock(),before=structuredClone(s.devices),p=run(s,move(s,'assign',{rep:s.reps[0].id}));
 assert.deepEqual(p.devices,before);const reloaded=JSON.parse(JSON.stringify(p));assert.deepEqual(reloaded.devices,before);
 assert.throws(()=>decide(p,'reject'),/reason/);const rejected=decide(reloaded,'reject','Incorrect recipient');assert.deepEqual(rejected.devices,before);
 assert.equal(rejected.events[0].phase,'rejected');assert.equal(rejected.requests![0].decision!.reason,'Incorrect recipient');
 const again=run(rejected,move(rejected,'assign',{rep:s.reps[1].id}));assert.equal(decide(again).devices[0].rep,s.reps[1].id);
});
test('self, same-role, missing and invalid identity cannot decide or mutate',()=>{
 const p=run(emptyState(),intake);
 assert.throws(()=>decide(p,'approve','',dm),/own request/);
 assert.throws(()=>decide(p,'approve','',{...dm,id:'another'}),/other manager/);
 assert.throws(()=>decide(p,'approve','',{...om,id:dm.id}),/own request/);
 assert.throws(()=>applyCommand(emptyState(),intake,'actor'),/manager/);
 assert.throws(()=>run(emptyState(),intake,{...dm,role:'Admins' as any}),/manager/);
 assert.throws(()=>run(emptyState(),intake,{...dm,role:null,canEdit:true}),/manager/);
});
test('either manager can initiate but only opposite role can approve',()=>{
 const p=run(emptyState(),intake,om);assert.equal(decide(p,'approve','',dm).devices.length,1);
});
test('direct transfer and reassignment before approved warehouse return are blocked',()=>{
 let s=stock();s=decide(run(s,move(s,'assign',{rep:s.reps[0].id})));
 assert.throws(()=>run(s,move(s,'assign',{rep:s.reps[1].id})),/Return the device/);
 s=run(s,move(s,'warehouse',{warehouse:'Main warehouse'}));assert.equal(s.devices[0].rep,s.reps[0].id);
 assert.throws(()=>run(s,move(s,'assign',{rep:s.reps[1].id})),/Return the device/);
 s=decide(s);s=decide(run(s,move(s,'assign',{rep:s.reps[1].id})));assert.equal(s.devices[0].rep,s.reps[1].id);
});
test('one pending request per device and pending serial/TID reservations',()=>{
 let s=stock();s=run(s,move(s,'maintenance'));assert.throws(()=>run(s,move(s,'inspect')),/pending request/);
 const p=run(emptyState(),intake);assert.throws(()=>run(p,intake),/reserved/);
 assert.throws(()=>run(p,{...intake,rows:[{tid:'002',serial:'S001',model:'N950'}]}),/Serial is reserved/);
 assert.throws(()=>run(p,{...intake,rows:[{tid:'001',serial:'S002',model:'N950'}]}),/TID is reserved/);
 assert.equal(run(decide(p,'reject','Duplicate delivery'),intake).devices.length,0);
});
test('stale state and destination references are revalidated at approval',()=>{
 let s=stock();const p=run(s,move(s,'assign',{rep:s.reps[0].id}));p.devices[0].updated='external-change';
 const before=JSON.stringify(p);assert.throws(()=>decide(p),/state changed/);assert.equal(JSON.stringify(p),before);
 const q=run(s,move(s,'assign',{rep:s.reps[0].id}));q.reps=[];assert.throws(()=>decide(q),/representative/);
 const x=run(emptyState(),intake);x.devices=structuredClone(s.devices);assert.throws(()=>decide(x),/TID already/);
});
test('bulk validation and stale bulk approval are atomic',()=>{
 let s=applyConfirmed(emptyState(),{...intake,rows:[...intake.rows,{tid:'002',serial:'S002',model:'N950'}]});
 const before=JSON.stringify(s);assert.throws(()=>run(s,{...move(s,'maintenance'),ids:[s.devices[0].id,'missing']}),/not found/);assert.equal(JSON.stringify(s),before);
 const p=run(s,{...move(s,'maintenance'),ids:s.devices.map(d=>d.id)});p.devices[1].updated='stale';const snapshot=JSON.stringify(p);
 assert.throws(()=>decide(p),/state changed/);assert.equal(JSON.stringify(p),snapshot);assert.equal(p.devices[0].status,'warehouse');
});
test('legacy documents and old immediate acknowledgements are not rewritten',()=>{
 const s=stock();delete s.requests;s.events.forEach(e=>{delete e.requestId;delete e.phase});
 const old=structuredClone(s.events);const p=run(s,move(s,'maintenance'));assert.deepEqual(p.events.slice(1),old);
 assert.throws(()=>run(p,{type:'approve',eventId:old[0].id}),/manual review/);assert.deepEqual(p.devices,s.devices);
});
test('new representative cannot bypass code uniqueness with an existing id',()=>{
 const s=stock();assert.throws(()=>run(s,{type:'settings',kind:'reps',id:s.reps[0].id,name:'New',code:'1',phone:'0500000002',region:'Central',city:'Riyadh'}),/code already/);
});
const event=(sub:string,group:string,revision:number,command:any)=>({requestContext:{http:{method:'POST'},authorizer:{jwt:{claims:{sub,username:sub,token_use:'access','cognito:groups':group}}}},body:JSON.stringify({revision,command})});
function memory(){let doc=initialDocument(),etag='0';return {read:async()=>({document:structuredClone(doc),etag}),write:async(next:any,expected?:string)=>{if(expected!==etag)throw {$metadata:{httpStatusCode:412}};doc=next;etag=String(next.revision)}};}
test('API identity comes from JWT; optimistic write allows only one simultaneous decision',async()=>{
 const store=memory();assert.equal((await handleState(event('dm','DeviceManagers',0,{...intake,identity:om,actor:'forged'}),store)).statusCode,200);
 const doc=(await store.read()).document;assert.equal(doc.state.devices.length,0);assert.equal(doc.state.requests[0].actorId,'dm');const command={type:'approve',requestId:doc.state.requests[0].id};
 assert.equal((await handleState(event('dm','OperationsManagers',1,command),store)).statusCode,400);
 assert.equal((await handleState(event('admin','Admins',1,command),store)).statusCode,400);
 assert.equal((await handleState(event('viewer','Viewers',1,command),store)).statusCode,403);
 assert.equal((await handleState(event('dual','DeviceManagers,OperationsManagers',1,command),store)).statusCode,403);
 const rs=await Promise.all([handleState(event('om','OperationsManagers',1,command),store),handleState(event('om2','OperationsManagers',1,command),store)]);
 assert.deepEqual(rs.map(x=>x.statusCode).sort(),[200,409]);const final=(await store.read()).document;assert.equal(final.state.devices.length,1);assert.equal(final.state.events.filter((e:any)=>e.phase==='approved').length,1);
});
test('API failed storage write confirms neither approval nor inventory update',async()=>{
 const p=run(emptyState(),intake);const store={read:async()=>({document:{revision:1,state:p},etag:'one'}),write:async()=>{throw Error('offline')}};
 const r=await handleState(event('om','OperationsManagers',1,{type:'approve',requestId:p.requests![0].id}),store);
 assert.equal(r.statusCode,503);assert.equal(p.devices.length,0);assert.equal(p.requests![0].status,'pending');
});
