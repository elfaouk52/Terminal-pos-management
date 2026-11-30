import {applyConfirmed as applyCommand} from './helpers';
import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseText,normalizeRows,validateRows,cellText} from '../src/import';
import {emptyState} from '../src/engine';
const parse=(v:string)=>normalizeRows(parseText(v));
test('screenshot comma input parses and saves successfully',()=>{const rows=parse('81112911, N7B605588960, n910');assert.deepEqual(rows,[{tid:'81112911',serial:'N7B605588960',model:'n910'}]);const s=applyCommand(emptyState(),{type:'intake',bank:'SNB',warehouse:'Main warehouse',rows,condition:{charger:true,screen:'Good',damage:''}},'tester');assert.equal(s.devices[0].tid,'81112911')});
test('Excel tabs, semicolons, Arabic comma, CRLF and quoted models',()=>{for(const d of ['\t',';', '،'])assert.equal(parse(['0001','S001','N910'].join(d))[0].tid,'0001');assert.equal(parse('TID,Serial,Model\r\n0001,S1,"Newland, N910"\r\n')[0].model,'Newland, N910')});
test('headers can be reordered, extra named columns ignored',()=>{assert.deepEqual(parse('Model,Serial,TID,Notes\nN910,S1,001,notes'),[{tid:'001',serial:'S1',model:'N910'}])});
test('missing cells and malformed CSV are actionable',()=>{assert.throws(()=>parse('001,S1'),/expected 3 columns/);assert.throws(()=>parse('001,,N910'),/Serial is required/);assert.throws(()=>parse('TID,Serial\n001,S1'),/Header/);assert.throws(()=>parse('001,S1,"N910'),/Unclosed/)});
test('duplicate input and existing archived devices are rejected',()=>{const rows=parse('1,S1,N910\n1,S2,N950');assert.throws(()=>validateRows(rows,[],'SNB'),/duplicate TID/);assert.throws(()=>validateRows(parse('1,S1,N910'),[{bank:'SNB',tid:'1',serial:'s1',archived:true}],'SNB'),/already exists/)});
test('no silent truncation above 200 rows',()=>{assert.throws(()=>parse(Array.from({length:201},(_,i)=>`${i},S${i},N910`).join('\n')),/Maximum 200/)});
test('Excel cells preserve text and zero formatting, reject precision loss and formulas',()=>{assert.equal(cellText({value:'000123'}),'000123');assert.equal(cellText({value:123,numFmt:'000000'}),'000123');assert.throws(()=>cellText({address:'A2',value:1234567890123456}),/Text/);assert.throws(()=>cellText({address:'A2',value:{formula:'1+1',result:2}}),/plain text/)});
test('server reports row and field for missing columns',()=>{assert.throws(()=>applyCommand(emptyState(),{type:'intake',bank:'SNB',warehouse:'Main warehouse',rows:[{tid:'1'}],condition:{charger:true,screen:'Good',damage:''}},'tester'),/Row 1: SERIAL is required/)});
test('real XLSX upload loads identifiers without losing leading zeros',async()=>{const module=await import('exceljs');const Excel=module.default||module;const {readFile}=await import('node:fs/promises');const w=new Excel.Workbook();const bytes=await readFile(new URL('./fixtures/identifiers.xlsx',import.meta.url));await w.xlsx.load(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as any);const matrix:string[][]=[];w.worksheets[0].eachRow(r=>matrix.push([1,2,3].map(c=>cellText(r.getCell(c)))));assert.deepEqual(normalizeRows(matrix),[{tid:'00081112911',serial:'N7B605588960',model:'N910'}])});


test('file review reports original row and column, keeps good rows and marks both copies of duplicates',async()=>{
 const {reviewImport}=await import('../src/import');
 const {rows,issues}=reviewImport(parseText('TID,Serial,Model\n001,S1,N910\n\n002,S1,\n003,S3,N950\n004,S4,N950'),[{tid:'004',serial:'old'}]);
 assert.deepEqual(rows.map(v=>v.line),[2,4,5,6]);
 assert.deepEqual(issues.map(v=>[v.line,v.field]),[[2,'Serial'],[4,'Serial'],[4,'Model'],[6,'TID']]);
});

test('the downloadable intake template preserves leading zeros when opened and imported',async()=>{
 const {makeIntakeTemplate}=await import('../src/bulk-import');
 const {Workbook}=await import('exceljs').then(mod=>mod.default||mod);
 const book=new Workbook();await book.xlsx.load(await makeIntakeTemplate(true));
 const ws=book.worksheets[0];
 assert.equal(ws.getColumn(1).numFmt,'@');
 assert.equal(ws.getColumn(2).numFmt,'@');
 const matrix:string[][]=[];ws.eachRow(r=>matrix.push([1,2,3].map(i=>cellText(r.getCell(i)))));
 assert.deepEqual(normalizeRows(matrix),[{tid:'00001234',serial:'SAMPLE-001',model:'Newland N950'}]);
});

test('a separator inside a quoted model does not change the input delimiter',()=>{
 assert.deepEqual(normalizeRows(parseText('0001,S001,"Newland; N910"')),[{tid:'0001',serial:'S001',model:'Newland; N910'}]);
});
