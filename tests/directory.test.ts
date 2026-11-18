import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleState,initialDocument} from '../server/core';
import {DirectoryProvider,ownerEmail} from '../server/directory';
function fixture(){
 let document:any=initialDocument(),etag='0',invitations=0;
 const accounts=new Map([[ownerEmail,{sub:'owner-sub',email:ownerEmail,verified:true,status:'CONFIRMED'}]]);
 const provider:DirectoryProvider={
  async lookup(email){return accounts.get(email)||null},
  async create(email){const user={sub:crypto.randomUUID(),email,verified:false,status:'FORCE_CHANGE_PASSWORD'};accounts.set(email,user);return user},
  async invite(){invitations++}
 };
 const store={async read(){return {document:structuredClone(document),etag}},async write(next:any,expected:string){if(etag!==expected)throw {$metadata:{httpStatusCode:412}};document=next;etag=String(next.revision)}};
 const call=async(sub:string,command?:any,groups='Admins')=>{const res=await handleState({requestContext:{http:{method:command?'POST':'GET'},authorizer:{jwt:{claims:{token_use:'access',sub,username:ownerEmail,'cognito:groups':groups}}}},body:JSON.stringify({revision:document.revision,command})},store,provider);return {status:res.statusCode,...JSON.parse(res.body)}};
 return {call,provider,accounts,invitations:()=>invitations};
}
const add={type:'addUser',name:'Finance approver',role:'FinanceManagers',email:'finance@example.com'};
test('owner invitation binds unique subject code and immediate directory permissions',async()=>{
 const f=fixture();const a=await f.call('owner-sub',add);assert.equal(a.status,200);assert.equal(f.invitations(),1);
 const user=a.users[0];const b=await f.call(user.sub,undefined,'');assert.equal(b.identity.role,'FinanceManagers');assert.equal(b.identity.code,user.code);assert.equal(b.users,undefined);
 assert.equal((await f.call('owner-sub',add)).status,400);
 const d=await f.call('owner-sub',{...add,type:'editUser',role:'Viewers'});assert.equal(d.users[0].code,user.code);
 assert.equal((await f.call(user.sub,{type:'settings'},'Admins')).status,403);
});
test('owner email claim, groups and unverified owner attribute cannot grant access to administration',async()=>{
 const f=fixture();assert.equal((await f.call('spoofed',add)).status,403);f.accounts.get(ownerEmail)!.verified=false;assert.equal((await f.call('owner-sub',add)).status,403);
});
test('email failure preserves registered identity for safe resend',async()=>{
 const f=fixture();f.provider.invite=async()=>{throw Error('Delivery failure')};
 const a=await f.call('owner-sub',add);assert.match(a.message,/delivery failed/);assert.equal(a.users.length,1);
 let delivered=false;f.provider.invite=async()=>{delivered=true};const b=await f.call('owner-sub',{type:'inviteUser',sub:a.users[0].sub});assert.equal(b.status,200);assert.ok(delivered);
});
