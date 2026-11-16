export type ImportRow={tid:string;serial:string;model:string};
export function parseText(text:string):string[][]{
 const first=text.replace(/^\uFEFF/,'').split(/\r?\n/).find(x=>x.trim())||'';
 const delimiter=first.includes('\t')?'\t':first.includes(';')?';':first.includes('،')?'،':',';
 const result:string[][]=[];let row:string[]=[],cell='',quoted=false;
 const s=text.replace(/^\uFEFF/,'');
 for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){cell+='"';i++}else if(quoted||!cell.trim()){quoted=!quoted}else cell+=c;}
 else if(c===delimiter&&!quoted){row.push(cell.trim());cell=''}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell.trim());result.push(row);row=[];cell=''}else cell+=c;}
 if(quoted)throw Error('Unclosed quotation mark. Check the pasted CSV.');row.push(cell.trim());result.push(row);return result;
}
const aliases=[['tid','terminalid','terminal id','رقم الجهاز','رقم الطرفية'],['serial','serial number','serialnumber','sn','s/n','السيريال','الرقم التسلسلي'],['model','device model','devicemodel','الموديل','نوع الجهاز']];
export function normalizeRows(matrix:string[][]):ImportRow[]{
 const indexed=matrix.map((cells,i)=>({cells:cells.map(c=>String(c??'').trim()),line:i+1})).filter(r=>r.cells.some(Boolean));
 if(!indexed.length)return [];
 const names=indexed[0].cells.map(c=>c.toLowerCase());const mapping=aliases.map(a=>names.findIndex(c=>a.includes(c)));
 const header=mapping.every(i=>i>=0);if(!header&&mapping.some(i=>i>=0))throw Error('Header must include TID, Serial and Model.');
 const records=header?indexed.slice(1):indexed;
 if(records.length>200)throw Error('Maximum 200 devices per import. Split this file into smaller batches.');
 return records.map(({cells,line})=>{
  if(!header&&cells.length!==3)throw Error(`Row ${line}: expected 3 columns (TID, Serial, Model), found ${cells.length}.`);
  const values=(header?mapping:[0,1,2]).map(i=>cells[i]||'');
  values.forEach((v,i)=>{const name=['TID','Serial','Model'][i];if(!v)throw Error(`Row ${line}: ${name} is required.`);if(v.length>150)throw Error(`Row ${line}: ${name} exceeds 150 characters.`);if(/[\t\r\n]/.test(v))throw Error(`Row ${line}: ${name} must be on one line.`)});
  return {tid:values[0],serial:values[1],model:values[2]};
 });
}
export function validateRows(rows:ImportRow[],devices:any[],bank:string){
 if(!rows.length)throw Error('Add at least one device.');const tids=new Set<string>(),serials=new Set<string>();
 rows.forEach((r,i)=>{const tid=r.tid.toLowerCase(),serial=r.serial.toLowerCase();if(tids.has(tid))throw Error(`Device ${i+1}: duplicate TID ${r.tid} in this import.`);if(serials.has(serial))throw Error(`Device ${i+1}: duplicate serial ${r.serial} in this import.`);if(devices.some(d=>d.bank===bank&&d.tid.toLowerCase()===tid))throw Error(`Device ${i+1}: TID ${r.tid} already exists for ${bank}.`);if(devices.some(d=>d.serial.toLowerCase()===serial))throw Error(`Device ${i+1}: serial ${r.serial} already exists.`);tids.add(tid);serials.add(serial)});return rows;
}
export function cellText(cell:any):string{
 const v=cell.value;if(v==null)return '';
 if(typeof v==='number'){if(!Number.isSafeInteger(v)||String(Math.abs(v)).length>15)throw Error(`Cell ${cell.address}: store identifiers as Text in Excel to avoid rounding.`);return /^0+$/.test(cell.numFmt||'')?String(v).padStart(cell.numFmt.length,'0'):String(v)}
 if(typeof v==='string')return v;
 if(v.richText)return v.richText.map((x:any)=>x.text).join('');
 throw Error(`Cell ${cell.address}: use plain text, not formulas, dates or linked values.`);
}
