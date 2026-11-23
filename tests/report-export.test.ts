import assert from 'node:assert/strict';
import {test} from 'node:test';
import Excel from 'exceljs';
import {reportWorkbook} from '../src/report-export';

test('Excel reports keep Arabic, leading zeros, literal notes, and rows across UI page boundaries', async()=>{
  const notes = '=1+1';
  const headers = ['رقم الجهاز', 'السيريال', 'الملاحظة'];
  const rows = Array.from({length: 205}, (_, i)=>[String(i).padStart(5, '0'), '00001234', notes]);
  const workbook = new Excel.Workbook();
  await workbook.xlsx.load(await reportWorkbook('التوجيه', [headers, ...rows], true));
  const sheet = workbook.getWorksheet('التوجيه')!;
  assert.equal(sheet.rowCount, 206);
  assert.equal(sheet.getCell('A1').value, headers[0]);
  assert.equal(sheet.getCell('A2').value, '00000');
  assert.equal(sheet.getCell('A206').value, '00204');
  assert.equal(sheet.getCell('B206').value, '00001234');
  assert.equal(sheet.getCell('C206').value, notes);
  assert.equal(sheet.views[0].rightToLeft, true);
});
