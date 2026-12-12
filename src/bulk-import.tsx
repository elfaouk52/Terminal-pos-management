import CameraScan from './camera-scan';
import {t,useLanguage} from './i18n';
import React,{useMemo,useRef,useState} from 'react';
import {parseText,reviewImport,cellText,type ImportProblem} from './import';
import {reconcile} from './serial-reconciliation';
import {downloadWorkbook} from './report-export';

type Props={
  scans:string[];setScans:(v:string[])=>void;onChange:(v:string)=>void;
  devices:{tid:string;serial:string;bank?:string}[];bank:string;onReading:(v:boolean)=>void;
  charger?:{included:(serial:string)=>boolean;update:(serial:string,included:boolean)=>void};
  screen?:{value:(serial:string)=>string;update:(serial:string,value:string)=>void};
};
export async function makeIntakeTemplate(rtl:boolean){
  const module=await import('exceljs');
  const workbook=new (module.default||module).Workbook();
  const ws=workbook.addWorksheet('Devices',{views:[{state:'frozen',ySplit:1,rightToLeft:rtl}]});
  ws.columns=[{header:'TID',width:23},{header:'Serial',width:28},{header:'Model',width:25}];
  for(const index of [1,2,3])ws.getColumn(index).numFmt='@';
  ws.addRow(['00001234','SAMPLE-001','Newland N950']);
  ws.getRow(1).font={bold:true};
  return workbook.xlsx.writeBuffer();
}
const errors={
  size:'Maximum file size is 2 MB.',sheet:'Worksheet is too large. Use a clean sheet with only your import data.',
  format:'Use .xlsx, .csv or .tsv. Save old .xls files as .xlsx first.',empty:'No worksheets found.',
  read:'Unable to read this file. Save a fresh .xlsx copy.',
};
export default function BulkImport({bank,scans,setScans,onChange,devices,onReading,charger,screen}:Props){
  const [fileError,setFileError]=useState(''),[fileName,setFileName]=useState(''),[sheet,setSheet]=useState('');
  const [reading,setReading]=useState(false),[entry,setEntry]=useState(''),[templateError,setTemplateError]=useState(false);
  const [matrix,setMatrix]=useState<string[][]>([]),[cellIssues,setCellIssues]=useState<ImportProblem[]>([]);
  const workbook=useRef<import('exceljs').Workbook|null>(null);
  const language=useLanguage();
  const review=useMemo(()=>reviewImport(matrix,devices,bank),[matrix,devices,bank]);
  const issues=[...cellIssues,...review.issues];
  const invalid=new Set(issues.map(v=>v.line));
  const ready=review.rows.filter(r=>!invalid.has(r.line));
  const result=reconcile(ready.map(({row})=>row.serial),scans);

  function useMatrix(values:string[][],errors:ImportProblem[]=[]){
    setMatrix(values);setCellIssues(errors);setEntry('');
    const {rows,issues}=reviewImport(values,devices,bank);
    const quote=(v:string)=>'"'+v.replaceAll('"','""')+'"';
    onChange(errors.length||issues.length||!rows.length?'':[['TID','Serial','Model'],...rows.map(({row})=>[row.tid,row.serial,row.model])].map(r=>r.map(quote).join('\t')).join('\n'));
  }
  function selectSheet(name:string){
    setSheet(name);setFileError('');useMatrix([]);
    try{
      const ws=workbook.current!.getWorksheet(name)!;
      if(ws.rowCount>10000||ws.columnCount>100)throw Error(errors.sheet);
      const values:string[][]=[],problems:ImportProblem[]=[];
      ws.eachRow({includeEmpty:true},(row,line)=>{
        const cells:string[]=[];
        for(let i=1;i<=ws.columnCount;i++){
          const cell=row.getCell(i);
          try{cells.push(cellText(cell));}
          catch{cells.push('');problems.push({line,field:cell.address,message:'Use plain text for this cell.'});}
        }
        while(cells.length>3&&!cells[cells.length-1])cells.pop();
        values[line-1]=cells;
      });
      useMatrix(values,problems);
    }catch(error){setFileError((error as Error).message);}
  }
  async function upload(file:File){
    setReading(true);onReading(true);setFileError('');setFileName(file.name);useMatrix([]);setSheet('');workbook.current=null;
    try{
      if(file.size>2*1024*1024)throw Error(errors.size);
      if(/\.(csv|tsv)$/i.test(file.name))useMatrix(parseText(await file.text()));
      else if(/\.xlsx$/i.test(file.name)){
        const module=await import('exceljs');
        const w=new (module.default||module).Workbook();await w.xlsx.load(await file.arrayBuffer());
        if(!w.worksheets.length)throw Error(errors.empty);
        workbook.current=w;selectSheet(w.worksheets[0].name);
      }else throw Error(errors.format);
    }catch(e){const message=(e as Error).message;setFileError([...Object.values(errors),'Unclosed quotation mark. Check the pasted CSV.'].includes(message)?message:errors.read);}
    finally{setReading(false);onReading(false);}
  }
  async function template(){setTemplateError(false);try{downloadWorkbook(await makeIntakeTemplate(language==='ar'),'arrab-device-intake-template.xlsx');}catch{setTemplateError(true);}}
  return <fieldset><legend>{t('Import devices')}</legend>
    <button type="button" onClick={template}>{t('Download Excel template')}</button>
    {templateError&&<small role="alert">{t('Could not export the report. Try again.')}</small>}
    <label>{t('Upload Excel or CSV')} *<input type="file" accept=".xlsx,.csv,.tsv" disabled={reading} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);e.target.value='';}}/></label>
    <small>{t('Replace the sample row. Keep TID and serial as text. Maximum 200 devices and 2 MB.')}</small>
    {reading&&<p role="status">{t('Reading file…')}</p>}{fileName&&<small dir="auto">{fileName}</small>}
    {(workbook.current?.worksheets.length||0)>1&&<label>{t('Worksheet')}<select value={sheet} disabled={reading} onChange={e=>selectSheet(e.target.value)}>{workbook.current!.worksheets.map(s=><option key={s.name}>{s.name}</option>)}</select></label>}
    {fileError&&<div role="alert" className="error">{t(fileError)}</div>}
    {!!issues.length&&<div role="alert" className="error"><b>{t('Correct the file and upload it again.')}</b><ul>{issues.map((issue,i)=><li key={i}>{t('Row')} {issue.line} · {t(issue.field)} · {t(issue.message)}</li>)}</ul></div>}
    {!!ready.length&&<><p>{t('Valid rows')} · {ready.length}</p>
    {!issues.length&&<><label>{t('Scan serial to verify')} *<input autoComplete="off" value={entry} onPaste={e=>e.preventDefault()} onChange={e=>setEntry(e.target.value)} onKeyDown={e=>{
      if((e.key==='Enter'||e.key==='Tab')&&entry.trim()){e.preventDefault();setScans([...scans,entry.trim()]);setEntry('');}
    }}/></label>
    <CameraScan onScan={serial=>setScans([...scans,serial.trim()])}/>
    <p role="status">{t(result.matched?'Batch matched':'Serial verification')} · {t('Remaining serials')} {result.missing.length} · {t('Extra scans')} {result.extra.length}</p>
    {result.extra.map(({serial,index})=><button key={index} type="button" onClick={()=>setScans(scans.filter((_,i)=>i!==index))}>{serial} · {t('Remove')}</button>)}</>}
    <div className="tablewrap import-preview"><table><thead><tr>{['Row','TID','Serial','Model',...(charger?['Charger']:[]),...(screen?['Screen']:[])].map(title=><th key={title}>{t(title)}</th>)}</tr></thead>
    <tbody>{ready.map(({line,row})=><tr key={line}><td>{line}</td><td><bdi>{row.tid}</bdi></td>
      <td className={result.missing.includes(row.serial)?'serial-missing':'serial-matched'}><bdi>{row.serial}</bdi> · {t(result.missing.includes(row.serial)?'Awaiting serial scan':'Serial matched')}</td><td>{row.model}</td>
      {charger&&<td><input type="checkbox" aria-label={t('Charger included')+' '+row.serial} checked={charger.included(row.serial)} onChange={e=>charger.update(row.serial,e.target.checked)}/></td>}
      {screen&&<td><select aria-label={t('Screen')+' '+row.serial} value={screen.value(row.serial)} onChange={e=>screen.update(row.serial,e.target.value)}>{['Good','Broken'].map(v=><option key={v} value={v}>{t(v)}</option>)}</select></td>}
    </tr>)}</tbody></table></div></>}
  </fieldset>;
}
