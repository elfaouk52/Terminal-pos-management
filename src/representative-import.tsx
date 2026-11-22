import React,{useState} from 'react';
import type {Worksheet} from 'exceljs';
import type {State} from './engine';
import {fields,headers,previewSheet} from './representative-import-data';

type Props={state:State;busy:boolean;submit:(command:any)=>Promise<boolean>;language?:'en'|'ar'};
export default function RepresentativeImport({state,busy,submit,language='en'}:Props){
 const ar=language==='ar';
 const [sheet,setSheet]=useState<Worksheet|null>(null);
 const [fileName,setFileName]=useState('');
 const [reading,setReading]=useState(false);
 const [message,setMessage]=useState('');
 const [fileKey,setFileKey]=useState(0);
 async function template(){
  try{
   const {Workbook}=await import('exceljs');
   const workbook=new Workbook();
   const page=workbook.addWorksheet(ar?'المناديب':'Representatives');
   page.columns=headers[language].map(header=>({header,width:25,style:{numFmt:'@'}}));
   page.getRow(1).font={bold:true};
   const contents=await workbook.xlsx.writeBuffer();
   const url=URL.createObjectURL(new Blob([contents as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
   const link=document.createElement('a');link.href=url;link.download='representatives.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setMessage(e.message)}
 }
 async function load(file?:File){
  setSheet(null);setMessage('');setFileName(file?.name||'');
  if(!file)return;
  setReading(true);
  try{
   if(file.size>2*1024*1024||!file.name.toLowerCase().endsWith('.xlsx'))throw Error(ar?'اختر ملف XLSX بحجم أقصاه 2 ميغابايت':'Choose an XLSX file up to 2 MB');
   const {Workbook}=await import('exceljs');
   const workbook=new Workbook();await workbook.xlsx.load(await file.arrayBuffer());
   const first=workbook.worksheets[0];
   if(!first)throw Error(ar?'المصنف فارغ':'The workbook is empty');
   setSheet(first);
  }catch(e){setMessage(e.message)}finally{setReading(false)}
 }
 let preview:ReturnType<typeof previewSheet>=[];
 let sheetError='';
 if(sheet){try{preview=previewSheet(sheet,state.reps,state.regions,language)}catch(e){sheetError=e.message}}
 const valid=preview.length>0&&!preview.some(r=>r.error);
 async function confirm(){
  if(!valid||busy||reading)return;
  const saved=await submit({type:'settings',kind:'repImport',rows:preview.map(r=>r.values)});
  if(saved){setSheet(null);setFileName('');setFileKey(n=>n+1);setMessage(ar?'تم استيراد المناديب':'Representatives imported')}
 }
 return <details className="panel"><summary>{ar?'استيراد المناديب من Excel':'Import representatives from Excel'}</summary>
 <div className="toolbar"><button type="button" onClick={template}>{ar?'تنزيل نموذج Excel':'Download Excel template'}</button>
 <label>{ar?'ملف Excel':'Excel file'}<input key={fileKey} type="file" accept=".xlsx" disabled={busy||reading} onChange={e=>void load(e.target.files?.[0])}/></label></div>
 <p>{ar?'ضع العناوين في الصف الأول من الورقة الأولى. استخدم تنسيق النص للكود ورقم الهاتف للحفاظ على الأصفار في البداية.':'Use the first row of the first worksheet for headers. Format code and phone as Text to keep leading zeros.'}</p>
 {reading&&<p role="status">{ar?'جارٍ قراءة الملف…':'Reading file…'}</p>}
 {message&&<p role="status">{message}</p>}{sheetError&&<p role="alert">{sheetError}</p>}
 {preview.length>0&&<><strong>{fileName} · {preview.length} {ar?'صف':'rows'}</strong>
 <div className="tablewrap" style={{maxHeight:260,overflow:'auto'}}><table><thead><tr><th>#</th>{headers[language].map(h=><th key={h}>{h}</th>)}<th>{ar?'التحقق':'Validation'}</th></tr></thead>
 <tbody>{preview.map(r=><tr key={r.line}><td>{r.line}</td>{fields.map(f=><td key={f}>{r.values[f]}</td>)}<td>{r.error|| (ar?'جاهز':'Ready')}</td></tr>)}</tbody></table></div>
 <button type="button" className="primary" disabled={busy||reading||!valid} onClick={confirm}>{ar?'حفظ الدفعة':'Save batch'}</button></>}
 </details>;
}
