import {applyConfirmed as applyCommand} from './helpers';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState} from '../src/engine.ts';
const condition={charger:true,screen:'Good',damage:''};
const intake={type:'intake',rows:[{tid:'001',serial:'S001',model:'N950'}],bank:'SNB',warehouse:'Main warehouse',condition,note:'DELIVERY-01'};
const action=(s:any,a:string,extra:any={})=>applyCommand(s,{type:'action',ids:[s.devices[0].id],action:a,condition,note:'RECEIPT-01',...(a==='repair'?{receipts:{[s.devices[0].id]:{work:'Tested',operating:'working',costSar:0}}}:{}),...extra},'tester');
test('full lifecycle preserves TID and complete replacement history',()=>{
 let s=applyCommand(emptyState(),intake,'tester');s=applyCommand(s,{type:'settings',kind:'reps',name:'Rep 1',region:'Central',code:'R1',phone:'0500000001',city:'Riyadh'},'tester');s=applyCommand(s,{type:'settings',kind:'reps',name:'Rep 2',region:'Western',code:'R2',phone:'0500000002',city:'Jeddah'},'tester');
 s=action(s,'assign',{rep:s.reps[0].id});s=action(s,'warehouse',{warehouse:'Main warehouse'});s=action(s,'assign',{rep:s.reps[1].id});
 s=action(s,'maintenance',{condition:{charger:false,screen:'Broken',damage:'Cracked panel'}});s=action(s,'repair',{serial:'S002',warehouse:'Main warehouse'});
 assert.equal(s.devices[0].tid,'001');assert.deepEqual(s.devices[0].serials,['S001','S002']);assert.equal(s.events[0].before?.serial,'S001');assert.equal(s.events[0].before?.condition.screen,'Broken');
 s=action(s,'terminate');assert.equal(s.devices[0].status,'terminated');assert.throws(()=>action(s,'assign',{rep:s.reps[0].id}),/Terminated/);
 s=action(s,'archive');assert.equal(s.devices[0].archived,true);s=action(s,'restore');assert.equal(s.devices[0].archived,false);assert.equal(s.devices[0].status,'terminated');assert.equal(s.events.filter(e=>e.phase==='approved').length,9);
});
test('reject duplicate IDs, serials, invalid transitions and references',()=>{
 const s=applyCommand(emptyState(),intake,'tester');assert.throws(()=>applyCommand(s,intake,'tester'),/TID already/);assert.throws(()=>action(s,'repair'),/maintenance/);assert.throws(()=>action(s,'assign',{rep:'unknown'}),/representative/);assert.throws(()=>action(s,'warehouse'),/assigned/);
 const t=applyCommand(s,{...intake,rows:[{tid:'002',serial:'S002',model:'N950'}]},'tester');const m=action(t,'maintenance');assert.throws(()=>action(m,'repair',{serial:'S002',warehouse:'Main warehouse'}),/serial already/);assert.throws(()=>action(s,'inspect',{note:''}),/required/);
});
test('failed bulk operations cannot partly mutate original records',()=>{
 const s=applyCommand(emptyState(),intake,'tester'),before=JSON.stringify(s);
 assert.throws(()=>applyCommand(s,{...intake,rows:[{tid:'002',serial:'S002',model:'N950'},{tid:'003',serial:'S001',model:'N950'}]},'tester'),/Serial already/);assert.equal(JSON.stringify(s),before);
});
test('same serial can return from maintenance, no duplicated serial history',()=>{
 let s=applyCommand(emptyState(),intake,'tester');s=action(s,'maintenance');s=action(s,'repair',{warehouse:'Main warehouse',serial:'S001'});assert.equal(s.devices[0].serials.length,1);
});

