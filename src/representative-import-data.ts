import {cellText} from './import';
import type {Rep} from './engine';
export const fields=['name','code','phone','region','city'] as const;
type Field=typeof fields[number];
export type RepresentativeRow=Record<Field,string>;
export const headers={
 en:['Name','Code','Phone','Region','City'],
 ar:['اسم المندوب','كود المندوب','رقم الجوال','المنطقة','المدينة']
};
const aliases=[
 ['representative name','اسم','الاسم','اسم المندوب'],
 ['representative code','كود','الكود','رمز المندوب'],
 ['phone number','mobile','رقم الهاتف','الهاتف','هاتف','جوال','الجوال','رقم التليفون'],
 ['sales region','منطقة'],['مدينة']
];
const limits=[150,50,30,150,100];
type Language='en'|'ar';
export function validateRepresentative(row:any,existing:Rep[],regions:string[],lang:Language='en'):RepresentativeRow{
 const ar=lang==='ar';
 const values={} as RepresentativeRow;
 for(const [index,field] of fields.entries()){
  const value=typeof row?.[field]==='string'?row[field].trim():'';
  if(!value||value.length>limits[index]||/[\r\n\t]/.test(value))throw Error(ar?'قيمة غير صالحة في '+headers.ar[index]:'Invalid field: '+headers.en[index]);
  values[field]=value;
 }
 const region=regions.find(r=>r.toLowerCase()===values.region.toLowerCase());
 if(!region)throw Error(ar?'المنطقة غير مسجلة':'Select a valid region');
 values.region=region;
 if(!/^[+0-9() -]{7,30}$/.test(values.phone)||!/[0-9]{1}/.test(values.phone))throw Error(ar?'رقم الهاتف غير صالح':'Enter a valid phone number');
 if(existing.some(r=>r.name.toLowerCase()===values.name.toLowerCase()))throw Error(ar?'اسم المندوب مكرر':'Representative already exists');
 if(existing.some(r=>r.code?.toLowerCase()===values.code.toLowerCase()))throw Error(ar?'كود المندوب مكرر':'Representative code already exists');
 return values;
}
export function previewSheet(sheet:any,existing:Rep[],regions:string[],lang:Language='en'){
 const ar=lang==='ar';
 if(sheet.rowCount>10000||sheet.columnCount>100)throw Error(ar?'ورقة العمل كبيرة جدًا':'Worksheet exceeds the import limits');
 const normalized=(s:string)=>s.trim().toLowerCase();
 const columnNumbers=fields.map((_,i)=>{
  const names=[headers.en[i],headers.ar[i],...aliases[i]].map(normalized);
  const columns:number[]=[];
  sheet.getRow(1).eachCell((cell:any,n:number)=>{if(names.includes(normalized(cellText(cell))))columns.push(n)});
  if(columns.length!==1)throw Error(ar?'يجب وجود عمود واحد بعنوان '+headers.ar[i]:'Expected one column for '+headers.en[i]);
  return columns[0];
 });
 const rows:{line:number;values:RepresentativeRow;error:string}[]=[];
 const known=[...existing];
 sheet.eachRow((record:any,line:number)=>{
  if(line===1)return;
  const values={} as RepresentativeRow;
  let error='';
  try{
   for(const [i,field] of fields.entries())values[field]=cellText(record.getCell(columnNumbers[i])).trim();
   if(!Object.values(values).some(Boolean))return;
   Object.assign(values,validateRepresentative(values,known,regions,lang));
   known.push({...values,id:''});
  }catch(e){error=e.message}
  rows.push({line,values,error});
  if(rows.length>200)throw Error(ar?'الحد الأقصى 200 مندوب لكل ملف':'Import up to 200 representatives per file');
 });
 if(!rows.length)throw Error(ar?'أضف بيانات المناديب أسفل العناوين':'Add representative rows below the headers');
 return rows;
}
