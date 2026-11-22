import type {Identity,CustodyRequest} from '../src/engine';
import type {Profile} from './directory';
import type {Store} from './core';

type Email={recipients:string[];subject:string;body:string};
export type Mail={send?:(email:Email)=>Promise<void>};
type Receipt={requestId:string;batch:string;actor:string;at:string;status:'sending'|'sent'|'unknown'|'failed'};
type Options={doc:any;etag?:string;store:Store;identity:Identity;command:any;view:(doc:any)=>any;mail:Mail;context:any};
const actionLabels:Record<string,string>={
 assign:'تسليم لمندوب / Assignment',warehouse:'عودة للمستودع / Warehouse return',maintenance:'إرسال للصيانة / Maintenance',
 repair:'استلام من الصيانة / Repair return',repairFailed:'تعذّر الإصلاح / Unsuccessful repair',terminate:'إرجاع للبنك / Bank return',
 inspect:'تحديث الحالة / Condition update',intake:'استلام من البنك / Bank intake',archive:'أرشفة / Archive',restore:'استعادة / Restore'
};
function pending(r:CustodyRequest){return r.changes.filter(c=>(c.status??r.status)==='pending').length}
function recipients(users:Profile[],actor:Identity) {
 const eligible=users.filter(u=>u.sub!==actor.id&&['OperationsManagers','FinanceManagers'].includes(u.role));
 const opposite=actor.role==='OperationsManagers'?'FinanceManagers':actor.role==='FinanceManagers'?'OperationsManagers':null;
 const other=eligible.filter(u=>u.role===opposite);
 return Array.from(new Set((other.length?other:eligible).map(u=>u.email.trim().toLowerCase()).filter(e=>/^[^\s@<>,;?&=#%]+@[^\s@<>,;?&=#%]+\.[^\s@<>,;?&=#%]+$/.test(e))));
}
function buildMail(requests:CustodyRequest[],to:string[],link:string):Email {
 const subject='مراجعة حركة أجهزة نقاط البيع | POS movement review';
 const entries=requests.map(r=>(actionLabels[r.command.action||r.command.type]||'حركة أجهزة / Device movement')+' · '+pending(r)+' · '+r.id);
 return {subject,recipients:to,body:['يرجى مراجعة الطلبات التالية واتخاذ القرار من شاشة الموافقات.','Please review the following requests in Terminal POS Management.','',...entries,'',link].join('\n')};
}
function mailto(email:Email){return 'mailto:?bcc='+email.recipients.map(encodeURIComponent).join(',')+'&subject='+encodeURIComponent(email.subject)+'&body='+encodeURIComponent(email.body)}
const sdkName='@aws-sdk/client-sesv2';
async function deliver(email:Email){
 let sdk;
 try{sdk=await import(sdkName)}catch{throw Object.assign(new Error('Email service unavailable'),{definitelyRejected:true})}
 const client=new sdk.SESv2Client({maxAttempts:1});
 await client.send(new sdk.SendEmailCommand({FromEmailAddress:process.env.REVIEW_SENDER,Destination:{BccAddresses:email.recipients},
   Content:{Simple:{Subject:{Charset:'UTF-8',Data:email.subject},Body:{Text:{Charset:'UTF-8',Data:email.body}}}}}));
}
export const defaultMail:Mail=process.env.REVIEW_SENDER?{send:deliver}:{};
const error=(status:number,message:string)=>({status,value:{error:message}});
export async function notifyReviewers({doc,etag,store,identity,command,view,mail,context}:Options){
 const ids=command.requestIds;
 if(!identity.role)return error(403,'Only the request creator can notify reviewers.');
 if(Object.keys(command).some(k=>!['type','requestIds'].includes(k))||!Array.isArray(ids)||!ids.length||ids.length>2||ids.some(id=>typeof id!=='string'||id.length>64)||new Set(ids).size!==ids.length)return error(400,'Select saved requests to notify.');
 const requests:CustodyRequest[]=ids.map(id=>doc.state.requests?.find((r:CustodyRequest)=>r.id===id));
 if(requests.some(r=>!r||r.actorId!==identity.id))return error(403,'Only the request creator can notify reviewers.');
 const receipts:Receipt[]=doc.reviewMail||[];
 const previous=(id:string)=>receipts.find(entry=>entry.requestId===id)?.status;
 const reply=(d:any,status:'sent'|'draft'|'unknown',link?:string)=>({status:200,value:{...view(d),reviewEmail:{status,...(link?{mailto:link}:{})}}});
 if(requests.some(r=>['sending','unknown'].includes(previous(r.id)||'')))return reply(doc,'unknown');
 const open=requests.filter(r=>previous(r.id)!=='sent');
 if(!open.length)return reply(doc,'sent');
 if(open.some(r=>!pending(r)))return error(409,'The requests no longer need a decision.');
 const to=recipients(doc.users||[],identity);
 if(!to.length)return error(409,'No other Finance or Operations manager is available.');
 if(to.length>50)return error(422,'Too many reviewers. Ask the owner to check the directory.');
 const host=String(context?.domainName||'');
 if(!/^[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com(?:\.cn)?$/.test(host)||host.split('.')[0]!==context.apiId)return error(503,'Review email is not configured.');
 const email=buildMail(open,to,'https://'+host+'/?view=approvals');
 if(!mail.send)return reply(doc,'draft',mailto(email));
 const batch=crypto.randomUUID(),at=new Date().toISOString(),selected=new Set(open.map(r=>r.id));
 const reserved:Receipt[]=open.map(r=>({requestId:r.id,batch,actor:identity.id,at,status:'sending'}));
 // Reserve before delivery and never retry an ambiguous transport outcome.
 await store.write({...doc,revision:doc.revision+1,reviewMail:[...receipts.filter(r=>!selected.has(r.requestId)),...reserved]},etag);
 let status:Receipt['status']='sent';
 try{await mail.send(email)}catch(e:any){
   const n=e?.$metadata?.httpStatusCode;
   status=(e?.definitelyRejected||(n>=400&&n<500&&n!==408))?'failed':'unknown';
 }
 for(let attempt=0;attempt<4;attempt++){
   const latest=await store.read(),current=latest.document;
   if(current.maintenanceReset?.status==='running'||!current.reviewMail?.some((r:Receipt)=>r.batch===batch))return error(409,'Workspace changed. Refresh and retry.');
   const finished={...current,revision:current.revision+1,reviewMail:current.reviewMail.map((r:Receipt)=>r.batch===batch?{...r,status}:r)};
   try{await store.write(finished,latest.etag)}catch(e:any){if(attempt<3&&[409,412].includes(e?.$metadata?.httpStatusCode))continue;throw e}
   return status==='failed'?reply(finished,'draft',mailto(email)):reply(finished,status==='sent'?'sent':'unknown');
 }
 return error(503,'Email delivery could not be confirmed.');
}
