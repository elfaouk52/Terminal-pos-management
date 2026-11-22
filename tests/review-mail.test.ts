import test from 'node:test';
import assert from 'node:assert/strict';
import {notifyReviewers,type Mail} from '../server/review-mail';
import type {Identity} from '../src/engine';
const identity:Identity={id:'maker',name:'Maker',role:'OperationsManagers'};
const command={type:'notifyReviewers',requestIds:['r']};
const context={domainName:'pilot.execute-api.eu-north-1.amazonaws.com',apiId:'pilot'};
function fixture(){
 let doc:any={revision:1,state:{requests:[{id:'r',actorId:'maker',command:{action:'warehouse'},status:'mixed',changes:[{status:'pending'},{status:'approved'}]}]},
 users:[{sub:'maker',role:'OperationsManagers',email:'self@example.test'},{sub:'reviewer',role:'FinanceManagers',email:'finance@example.test'},{sub:'other',role:'Viewers',email:'viewer@example.test'}]};
 const store={read:async()=>({document:doc,etag:String(doc.revision)}),write:async(value:any,tag?:string)=>{if(tag!==String(doc.revision))throw Object.assign(new Error('stale'),{$metadata:{httpStatusCode:412}});doc=value}};
 const mail:Mail={};
 return {store,mail,get doc(){return doc},run:(opts:any={})=>notifyReviewers({doc,etag:String(doc.revision),identity,command,view:(s:any)=>({revision:s.revision}),store,mail,context,...opts})};
}
test('optional draft addresses only the opposite reviewer and links to the saved queue',async()=>{
 const f=fixture();const res=await f.run();assert.equal(res.value.reviewEmail.status,'draft');
 const uri=new URL(res.value.reviewEmail.mailto);assert.equal(uri.searchParams.get('bcc'),'finance@example.test');assert.match(uri.searchParams.get('body')!,/view=approvals/);assert.equal(f.doc.revision,1);
});
test('cross-user requests and supplied recipients are rejected, completed requests cannot be notified',async()=>{
 const f=fixture();assert.equal((await f.run({identity:{...identity,id:'other'}})).status,403);
 assert.equal((await f.run({command:{...command,to:'elsewhere@example.test'}})).status,400);
 f.doc.state.requests[0].changes=[{status:'approved'}];assert.equal((await f.run()).status,409);
});
test('reserve before sending and merge unrelated concurrent edits without a second delivery',async()=>{
 const f=fixture();let count=0;f.mail.send=async email=>{count++;assert.deepEqual(email.recipients,['finance@example.test']);assert.equal((await f.run()).value.reviewEmail.status,'unknown');
 const v=await f.store.read();await f.store.write({...v.document,revision:v.document.revision+1,other:'kept'},v.etag)};
 assert.equal((await f.run()).value.reviewEmail.status,'sent');assert.equal((await f.run()).value.reviewEmail.status,'sent');assert.equal(f.doc.other,'kept');assert.equal(count,1);
});
test('preserve uncertain delivery and offer a manual draft on a confirmed rejection',async()=>{
 const f=fixture();let count=0;f.mail.send=async()=>{count++;throw Error('transport interrupted')};assert.equal((await f.run()).value.reviewEmail.status,'unknown');assert.equal((await f.run()).value.reviewEmail.status,'unknown');assert.equal(count,1);
 const g=fixture();g.mail.send=async()=>{throw Object.assign(new Error('rejected'),{$metadata:{httpStatusCode:400}})};assert.equal((await g.run()).value.reviewEmail.status,'draft');
});