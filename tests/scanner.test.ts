import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addScans,matchScan,scanIndex,scannerCommand,scanSummary} from '../src/scanner';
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
 const command=scannerCommand(state,rows,options);assert.deepEqual(command.replacements,[{id:'device',tid:'0001',serial:'newserial'}]);assert.deepEqual(command.conditions.device,{...device.condition,screen:'Broken'});assert.equal(device.serial,'old');
 assert.throws(()=>scannerCommand(state,[...rows,{...rows[0],serial:'another'}],options),/Multiple/);
});
test('mixed bank receipt produces one atomic command for new intake and matched devices',()=>{
 const rows=[{serial:'newserial',tid:'0001',model:''},{serial:'additional',tid:'0002',model:'N910'}];
 const command=scannerCommand(state,rows,{...options,mode:'intake',action:'inspect'});assert.equal(command.type,'scanBatch');assert.equal(command.commands[0].rows[0].tid,'0002');assert.equal(command.commands[1].replacements[0].tid,'0001');
});
test('mixed assign batch registers a new serial with the same movement as known devices',()=>{
 const rows=[{serial:'old',tid:'',model:''},{serial:'added',tid:'0004',model:'N950',resolution:'register' as const}];
 for(const action of ['assign','maintenance','terminate']){
  const cmd=scannerCommand(state,rows,{...options,action});
  assert.equal(cmd.commands[0].action,action);assert.equal(cmd.commands[1].action,action);
  assert.equal(cmd.commands[0].rows[0].serial,'added');assert.deepEqual(cmd.commands[1].ids,['device']);
 }
 assert.throws(()=>scannerCommand(state,[{...rows[1],tid:'0001'}],options),/already has TID/);
 assert.throws(()=>scannerCommand(state,[{...rows[1],resolution:'link'}],options),/matching bank/);
});
test('Assign summary counts current serial matches only; historical serial needs explicit TID resolution',()=>{
 const devices=[{...device,serial:'current',serials:['previous','current']}];
 const rows=addScans([],'CURRENT\nprevious\nnew\ncurrent');
 const summary=scanSummary(devices,rows);
 assert.equal(summary.knownCount,1);
 assert.deepEqual(summary.unknown.map(row=>row.serial),['previous','new']);
 assert.equal(matchScan(devices,summary.unknown[0],'SNB'),undefined);
});

test('indexed scan lookup prefers the current serial and scopes TID to the exact issuing bank',()=>{
 const other={...device,id:'other',bank:'Other bank',serial:'OTHER',serials:['ORIGINAL','OTHER']};
 const duplicate={...other,id:'historical-duplicate',archived:true};
 const index=scanIndex([device,other,duplicate]);
 const row={serial:' other ',tid:device.tid,model:''};
 assert.equal(matchScan(index,row,device.bank),other);
 assert.equal(matchScan(index,{...row,serial:'unknown'},device.bank),device);
 assert.equal(matchScan(index,{...row,serial:'unknown'},other.bank),other);
 assert.equal(matchScan(index,{...row,serial:'ORIGINAL',tid:''},other.bank),undefined);
});
