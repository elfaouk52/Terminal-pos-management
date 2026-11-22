import React,{useState} from 'react';
import type {Worksheet} from 'exceljs';
import type {State} from './engine';
import {fields,headers,previewSheet} from './representative-import-data';
type Props={state:State;busy:boolean;submit:(command:any)=>Promise<boolean>;language?:'en'|'ar'};
export default function RepresentativeImport({state,busy,submit,language='en'}:Props){
 const ar=language==='ar';
 const [sheet,setSheet]=useState<Worksheet|null>(null),[reading,setReading]=useState(false),[notice,setNotice]=useState(''),[fileKey,setFileKey]=useState(0);
 async function template(){
  try{
   const {Workbook}=await import('exceljs');const book=new Workbook();const page=book.addWorksheet(ar?'المناديب':'Representatives');
   page.columns=headers[language].map(header=>({header,width:25,style:{numFmt:'@'}}));page.getRow(1).font={bold:true};
   const bytes=await book.xlsx.writeBuffer();
   const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
   const link=document.createElement('a');link.href=url;link.download='representatives.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setNotice(e.message)}
 }
 async function load(file?:File){
  setSheet(null);setNotice('');if(!file)return;setReading(true);
  try{
   if(file.size>2*1024*1024||!file.name.toLowerCase().endsWith('.xlsx'))throw Error(ar?'اختر ملف XLSX بحجم أقصاه 2 ميغابايت':'Choose an XLSX file up to 2 MB');
   const {Workbook}=await import('exceljs');const book=new Workbook();await book.xlsx.load(await file.arrayBuffer());
   if(!book.worksheets[0])throw Error(ar?'المصنف فارغ':'The workbook is empty');
   setSheet(book.worksheets[0]);
  }catch(e){setNotice(e.message)}finally{setReading(false)}
 }
 let preview:ReturnType<typeof previewSheet>=[],error='';
 if(sheet){try{preview=previewSheet(sheet,state.reps,state.regions,language)}catch(e){error=e.message}}
 const valid=preview.length>0&&!preview.some(r=>r.error);
 async function confirm(){
  if(!valid||busy||reading)return;
  if(await submit({type:'settings',kind:'repImport',rows:preview.map(r=>r.values)})){
   setSheet(null);setFileKey(n=>n+1);setNotice(ar?'تم استيراد المناديب':'Representatives imported');
  }
 }
 return <details className="panel"><summary>{ar?'استيراد المناديب من Excel':'Import representatives from Excel'}</summary>
 <div className="toolbar"><button type="button" onClick={template}>{ar?'تنزيل نموذج Excel':'Download Excel template'}</button>
 <label>{ar?'ملف Excel':'Excel file'}<input key={fileKey} type="file" accept=".xlsx" disabled={busy||reading} onChange={e=>void load(e.target.files?.[0])}/></label></div>
 <p>{ar?'ضع العناوين في الصف الأول من الورقة الأولى. استخدم تنسيق النص للكود والهاتف للحفاظ على الأصفار في البداية.':'Use headers in the first row of the first worksheet. Format code and phone as Text to retain leading zeros.'}</p>
 {reading&&<p role="status">{ar?'جارٍ قراءة الملف…':'Reading file…'}</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
 {preview.length>0&&<><strong>{preview.length} {ar?'صف':'rows'}</strong><div className="tablewrap" style={{maxHeight:260,overflow:'auto'}}><table><thead><tr><th>#</th>{headers[language].map(h=><th key={h}>{h}</th>)}<th>{ar?'التحقق':'Validation'}</th></tr></thead>
 <tbody>{preview.map(r=><tr key={r.line}><td>{r.line}</td>{fields.map(f=><td key={f}>{r.values[f]}</td>)}<td>{r.error||(ar?'جاهز':'Ready')}</td></tr>)}</tbody></table></div>
 <button type="button" className="primary" disabled={busy||reading||!valid} onClick={confirm}>{ar?'حفظ الدفعة':'Save batch'}</button></>}
 </details>;
}