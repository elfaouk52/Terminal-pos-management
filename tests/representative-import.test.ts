import assert from 'node:assert/strict';
import {test} from 'node:test';
import Excel from 'exceljs';
import {applyCommand,emptyState} from '../src/engine';
import {previewSheet} from '../src/representative-import-data';
import {deviceManager as editor} from './helpers';
test('Arabic Excel headers, reordered columns, leading zeros and row-specific errors',async()=>{
 const book=new Excel.Workbook();const ws=book.addWorksheet('مناديب');
 ws.addRow(['المدينة','كود المندوب','اسم المندوب','المنطقة','رقم الجوال']);
 ws.addRow(['Riyadh',7,'Omar','central','0500000000']);ws.getCell('B2').numFmt='000';
 ws.addRow(['Riyadh','007','Other','Central','0500000001']);
 ws.addRow(['Riyadh','B','Third','Missing','0500000002']);
 const read=new Excel.Workbook();await read.xlsx.load(await book.xlsx.writeBuffer());
 const rows=previewSheet(read.worksheets[0],[],['Central']);
 assert.deepEqual(rows[0].values,{name:'Omar',code:'007',phone:'0500000000',region:'Central',city:'Riyadh'});
 assert.equal(rows[0].error,'');assert.match(rows[1].error,/code already/);assert.match(rows[2].error,/region/);assert.equal(rows[2].line,4);
});
test('bulk import authorizes server-side and commits no partial or spoofed edits',()=>{
 const row={name:'One',code:'01',phone:'0500000000',city:'Riyadh',region:'Central'};
 const initial=emptyState(),cmd={type:'settings',kind:'repImport',rows:[row,{...row,name:'Two',code:'02'}]};
 assert.throws(()=>applyCommand(initial,cmd,'forged',{id:'v',name:'Viewer',role:null}),/authorized/);
 assert.throws(()=>applyCommand(initial,{...cmd,rows:[row,{...row,id:'bad',editId:'bad'}]},'',editor),/Row 2/);
 assert.equal(initial.reps.length,0);const state=applyCommand(initial,cmd,'',editor);
 assert.equal(new Set(state.reps.map(r=>r.id)).size,2);
 assert.throws(()=>applyCommand(state,{...cmd,rows:[{...row,name:'one',code:'03'}]},'',editor),/already exists/);
});