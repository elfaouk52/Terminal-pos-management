import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import RequestPanel,{canDecide,movementRows,requestStatus,requestKind} from '../src/requests';
import {applyCommand,emptyState} from '../src/engine';
import {deviceManager as dm,operationsManager as om,applyConfirmed} from './helpers';
const condition={charger:true,screen:'Good',damage:''};
const intake={type:'intake',bank:'SNB',warehouse:'Main warehouse',condition,rows:[{tid:'1',serial:'s1',model:'N950'}]};
const location=(d:any)=>d.rep||d.warehouse||d.status;
test('pending intake is visible for review without appearing in confirmed inventory',()=>{
 const s=applyCommand(emptyState(),intake,dm.name,dm),r=s.requests![0];
 const html=renderToStaticMarkup(React.createElement(RequestPanel,{requests:s.requests!,identity:om,busy:false,location,decide:()=>{},viewDevice:()=>{}}));
 assert.equal(s.devices.length,0);assert.match(html,/New intake/);assert.match(html,/confirmed custody unchanged/);assert.match(html,/Approve and apply/);assert.match(html,/disabled=""[^>]*>Reject/);
 assert.equal(canDecide(r,dm),false);assert.equal(canDecide(r,{...dm,id:'second'}),false);assert.equal(canDecide(r,null),false);assert.equal(canDecide(r,{...dm,role:null}),false);
});
test('decision controls disappear after approval; CSV distinguishes request and applied events',()=>{
 let s=applyCommand(emptyState(),intake,dm.name,dm);s=applyCommand(s,{type:'approve',requestId:s.requests![0].id},om.name,om);
 const html=renderToStaticMarkup(React.createElement(RequestPanel,{requests:s.requests!,identity:om,busy:false,location,decide:()=>{},viewDevice:()=>{}}));
 assert.doesNotMatch(html,/Approve and apply/);assert.match(html,/Decision:/);
 const rows=movementRows(s,location);assert.equal(rows[1][3],'approved');assert.equal(rows[2][3],'requested');assert.equal(rows[1][15],om.name);assert.equal(s.devices.length,1);
});
test('the movement report exports only selected events without losing their approval details',()=>{
 const s=applyConfirmed(emptyState(),intake);
 const approved=s.events.filter(event=>event.phase==='approved');
 const rows=movementRows(s,location,approved,key=>key==='TID'?'رقم الجهاز':key);
 assert.equal(rows.length,2);
 assert.equal(rows[0][1],'رقم الجهاز');
 assert.equal(rows[1][3],'approved');
 assert.equal(rows[1][15],om.name);
 assert.equal(movementRows(s,location).length,3);
});
test('rejected proposal and reason remain visible without confirming intake',()=>{
 let s=applyCommand(emptyState(),intake,dm.name,dm);s=applyCommand(s,{type:'reject',requestId:s.requests![0].id,reason:'Wrong serial'},om.name,om);
 const html=renderToStaticMarkup(React.createElement(RequestPanel,{requests:s.requests!,identity:om,busy:false,location,decide:()=>{},viewDevice:()=>{}}));
 assert.match(html,/Wrong serial/);assert.match(html,/rejected/);assert.equal(s.devices.length,0);assert.equal(movementRows(s,location)[1][3],'rejected');
});
test('representative edit validates required fields and unique code, preserves ID/custody and records profile snapshots',()=>{
 let s=emptyState();for(const n of ['A','B'])s=applyConfirmed(s,{type:'settings',kind:'reps',name:n,code:n,phone:'0500000001',city:'Riyadh',region:'Central'});
 s=applyConfirmed(s,intake);s=applyConfirmed(s,{type:'action',action:'assign',ids:[s.devices[0].id],rep:s.reps[0].id,condition,note:'Handover'});
 const original=structuredClone(s);const c={type:'settings',kind:'reps',editId:s.reps[0].id,name:'Updated A',code:'A',phone:'0500000002',city:'Jeddah',region:'Western'};
 assert.throws(()=>applyCommand(s,{...c,code:'b'},dm.name,dm),/code already/);assert.throws(()=>applyCommand(s,{...c,city:''},dm.name,dm),/required/);assert.throws(()=>applyCommand(s,{...c,editId:'missing'},dm.name,dm),/not found/);
 const next=applyCommand(s,c,dm.name,dm);assert.equal(next.reps[0].id,s.reps[0].id);assert.deepEqual(next.devices,s.devices);assert.deepEqual(s,original);assert.equal(next.events[0].repBefore!.name,'A');assert.equal(next.events[0].repAfter!.name,'Updated A');assert.equal(next.events[0].actorId,dm.id);assert.equal(next.events[0].actorRole,dm.role);assert.equal(requestStatus(next,next.events[0]),'Profile audit — no custody change');const rows=movementRows(next,location);assert.equal(rows[1][3],'profile');assert.match(String(rows[1][20]),/Updated A/);assert.match(String(rows[1][19]),/Riyadh/);
});

test('approval filters classify combined intake by its destination and include failed repair in maintenance',()=>{
 for(const type of ['action','intake']){
  assert.equal(requestKind({type,action:'assign'}),'assign');
  assert.equal(requestKind({type,action:'terminate'}),'terminate');
 }
 assert.equal(requestKind({type:'action',action:'repairFailed'}),'maintenance');
 assert.equal(requestKind({type:'action',action:'inspect'}),'update');
 assert.equal(requestKind({type:'intake'}),'intake');
});
