import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Device,Event,emptyState,daysUntilServiceReturn,riyadhDate} from '../src/engine';
import Maintenance,{isServiceReturn,sortedActiveRepairs} from '../src/maintenance';

function device(id:string,dueDate?:string):Device {
  return { id,tid:id,serial:'SN'+id,serials:['SN'+id],status:'maintenance',model:'N950',bank:'SNB',
    warehouse:'',rep:'',condition:{screen:'Good',charger:false,damage:''},archived:false,
    created:'2026-10-01T07:00:00Z',updated:'2026-10-15T07:00:00Z',
    service:{status:'open',sentAt:'2026-10-15T07:00:00Z',dueDate} };
}
test('active service queue prioritizes overdue dates and retains legacy entries with unknown deadlines',()=>{
  const first=device('1','2026-11-15'),second=device('2','2026-11-17'),today=device('3','2026-11-19'),legacy=device('4');
  delete legacy.service;
  const input=[legacy,today,second,first,{...first,id:'archived',archived:true},{...second,id:'returned',status:'warehouse'}];
  assert.deepEqual(sortedActiveRepairs(input,'2026-11-19').map(d=>d.id),['1','2','3','4']);
  assert.equal(input[0].id,'4');
});
test('repair returns reference only confirmed receipts with supported historical evidence',()=>{
  const before=device('001');
  const event:Event={id:'ev',batch:'batch',action:'Receive from maintenance',actor:'Manager',before,
    after:{...before,status:'warehouse',warehouse:'Main warehouse'},at:'2026-11-04T08:00:00Z',device:before.id,tid:before.tid,note:'Returned'};
  assert.equal(isServiceReturn(event),true);
  for(const phase of ['requested','rejected'] as const)assert.equal(isServiceReturn({...event,phase}),false);
  assert.equal(isServiceReturn({...event,phase:'approved'}),true);
  assert.equal(isServiceReturn({...event,phase:'approved',after:before}),false);
});
test('maintenance register shows unresolved faults, known and missing deadlines and approved service actions only for editors',()=>{
  const state=emptyState();
  const faulty=device('001','2000-01-01');faulty.service!.status='unrepaired';
  state.devices=[faulty,device('002')];
  const render=(canEdit:boolean)=>renderToStaticMarkup(React.createElement(Maintenance,{state,busy:false,canEdit,viewDevice:()=>{},submit:async()=>true}));
  assert.match(render(true),/Still faulty/);assert.match(render(true),/Not recorded/);assert.match(render(true),/Update service/);
  assert.doesNotMatch(render(false),/Update service/);
});

test('service days use the Riyadh calendar boundary and leave unknown or invalid deadlines blank',()=>{
 const before=riyadhDate(new Date('2028-02-28T20:59:59Z'));
 const after=riyadhDate(new Date('2028-02-28T21:00:00Z'));
 assert.equal(daysUntilServiceReturn('2028-02-29',before),1);
 assert.equal(daysUntilServiceReturn('2028-02-29',after),0);
 assert.equal(daysUntilServiceReturn('2028-02-28',after),-1);
 assert.equal(daysUntilServiceReturn('2028-03-01',after),1);
 assert.equal(daysUntilServiceReturn(undefined,after),undefined);
 assert.equal(daysUntilServiceReturn('2027-02-29',after),undefined);
});
