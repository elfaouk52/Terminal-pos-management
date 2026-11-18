import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addScans,matchScan,scannerCommand} from '../src/scanner';
import {Device,emptyState} from '../src/engine';
const device:Device={id:'device',tid:'0001',serial:'old',bank:'SNB',model:'N950',warehouse:'Main warehouse',status:'warehouse',rep:'',condition:{charger:false,screen:'Cracked',damage:'chip'},created:'',updated:'',serials:['old'],archived:false};
const state={...emptyState(),devices:[device]};
const options={mode:'assign' as const,bank:'SNB',warehouse:'Main warehouse',rep:'rep',action:'assign',note:'receipt'};
test('scanner accepts consecutive keyboard lines, preserves zeros and deduplicates repeated reads',()=>{
 assert.deepEqual(addScans(addScans([],' 001 \r\nAbC\tABC'),'001').map(r=>r.serial),['001','AbC']);
 assert.throws(()=>addScans([],Array.from({length:201},(_,i)=>String(i)).join('\n')),/200/);
});
test('unknown serial resolves by bank and unchanged TID, preserving condition in proposal',()=>{
 const rows=[{serial:'newserial',tid:'0001',model:''}];
 assert.equal(matchScan(state.devices,rows[0],'Al Rajhi'),undefined);
 const command=scannerCommand(state,rows,options);assert.deepEqual(command.replacements,[{id:'device',tid:'0001',serial:'newserial'}]);assert.deepEqual(command.conditions.device,device.condition);assert.equal(device.serial,'old');
 assert.throws(()=>scannerCommand(state,[...rows,{...rows[0],serial:'another'}],options),/Multiple/);
});
test('mixed bank receipt produces one atomic command for new intake and matched devices',()=>{
 const rows=[{serial:'newserial',tid:'0001',model:''},{serial:'additional',tid:'0002',model:'N910'}];
 const command=scannerCommand(state,rows,{...options,mode:'intake',action:'inspect'});assert.equal(command.type,'scanBatch');assert.equal(command.commands[0].rows[0].tid,'0002');assert.equal(command.commands[1].replacements[0].tid,'0001');
});
