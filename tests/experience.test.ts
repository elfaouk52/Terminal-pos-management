import {test} from 'node:test';
import assert from 'node:assert/strict';
import {editSampleAccounts,sampleAccounts} from '../src/demo-accounts';
import {reportWorkbook} from '../src/report-export';
import {custodyAges} from '../src/custody-aging';
import {emptyState} from '../src/engine';
import {applyConfirmed} from './helpers';

test('deleting and replacing a training account gives the replacement a separate identity',()=>{
 const original=sampleAccounts(),user=original[0];
 const removed=editSampleAccounts(original,{type:'removeUser',sub:user.sub});
 assert.equal(removed.length,3);assert.equal(original.length,4);
 const replacement=editSampleAccounts(removed,{type:'addUser',name:'Replacement',email:'r@example.test',role:user.role,allowedPages:['Approvals'],permissions:['review','request']});
 assert.equal(replacement.length,4);
 assert.notEqual(replacement[3].sub,user.sub);
 assert.deepEqual(replacement[3].permissions,['review']);
 assert.deepEqual(replacement[3].allowedPages,['Approvals']);
});

test('custody age uses the confirmed handover and excludes warehouse stock',()=>{
 const condition={charger:true,screen:'Good',damage:''};
 let s=applyConfirmed(emptyState(),{type:'settings',kind:'reps',name:'Rep',region:'Central',code:'R1',phone:'0500000001',city:'Riyadh'});
 s=applyConfirmed(s,{type:'intake',bank:'SNB',warehouse:'Main warehouse',condition,rows:[{tid:'T1',serial:'S1',model:'N950'},{tid:'T2',serial:'S2',model:'N950'}]});
 s=applyConfirmed(s,{type:'action',action:'assign',ids:[s.devices[0].id],rep:s.reps[0].id,condition,note:'Handover'});
 const at=s.events[0].at;
 const ages=custodyAges(s,Date.parse(at)+31*86400000);
 assert.equal(ages.length,1);assert.equal(ages[0].days,31);
 const legacy=custodyAges({...s,events:[]});assert.equal(legacy[0].days,undefined);
});

test('Excel keeps free service numeric and missing cost empty',async()=>{
 const {Workbook}=await import('exceljs').then(mod=>mod.default||mod);
 const file=await reportWorkbook('Maintenance',[['Serial','Repair cost (SAR)'],['S1',0],['S2',undefined]],true);
 const book=new Workbook();await book.xlsx.load(file);
 assert.equal(book.worksheets[0].getCell('B2').value,0);
 assert.equal(book.worksheets[0].getCell('B3').value,null);
});

test('workspace configuration visibility follows the page grant while personal settings stay accessible',async()=>{
 const {canOpenPage}=await import('../src/account-permissions');
 assert.equal(canOpenPage({allowedPages:['Terminals']},'Workspace settings'),false);
 assert.equal(canOpenPage({allowedPages:['Workspace settings']},'Workspace settings'),true);
 assert.equal(canOpenPage({allowedPages:[]},'Settings'),true);
});
