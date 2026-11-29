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
 return {call,provider,accounts,invitations:()=>invitations,document:()=>document,seed:(value:any)=>{document=value;etag=String(value.revision)}};
}
const add={type:'addUser',name:'Finance approver',role:'FinanceLead',email:'finance@example.com'};
test('owner invitation binds unique subject code and immediate directory permissions',async()=>{
 const f=fixture();const a=await f.call('owner-sub',add);assert.equal(a.status,200);assert.equal(f.invitations(),1);
 const user=a.users[0];const b=await f.call(user.sub,undefined,'');assert.equal(b.identity.role,'FinanceLead');assert.equal(b.identity.code,user.code);assert.equal(b.users,undefined);
 assert.equal((await f.call('owner-sub',add)).status,400);
 const d=await f.call('owner-sub',{...add,type:'editUser',role:'FinanceOfficer'});assert.equal(d.users[0].code,user.code);
 assert.match((await f.call(user.sub,{type:'settings',kind:'warehouses',name:'Unauthorized'},'Admins')).error,/authorized account/);
});
test('owner email claim, groups and unverified owner attribute cannot grant access to administration',async()=>{
 const f=fixture();assert.equal((await f.call('spoofed',add)).status,403);f.accounts.get(ownerEmail)!.verified=false;assert.equal((await f.call('owner-sub',add)).status,403);
});
test('email failure preserves registered identity for safe resend',async()=>{
 const f=fixture();f.provider.invite=async()=>{throw Error('Delivery failure')};
 const a=await f.call('owner-sub',add);assert.match(a.message,/delivery failed/);assert.equal(a.users.length,1);
 let delivered=false;f.provider.invite=async()=>{delivered=true};const b=await f.call('owner-sub',{type:'inviteUser',sub:a.users[0].sub});assert.equal(b.status,200);assert.ok(delivered);
});

test('retrofit opaque account codes while retaining audit snapshots and compact identifiers',async()=>{
 const f=fixture();
 const state=initialDocument().state;
 const audit={actorCode:'USR-old',actorId:'old'};
 const users=[
   {sub:'old',code:'USR-old',email:'old@example.com',name:'Old user',role:'Viewers'},
   {sub:'existing',code:'TA009',email:'existing@example.com',name:'Existing user',role:'FinanceManagers'}
 ];
 f.seed({revision:4,state:{...state,events:[audit]},users});
 const first=await f.call('owner-sub');
 assert.equal(first.identity.code,'TA010');
 assert.deepEqual(first.users.map((u:any)=>u.code),['TA011','TA009']);
 assert.deepEqual(first.state.events,[audit]);
 const second=await f.call('old',undefined,'');
 assert.equal(second.status,403);
});

test('staff and owner can save language independently; target subject cannot be supplied by client',async()=>{
 const f=fixture();
 const owner=await f.call('owner-sub');
 assert.equal(owner.identity.code,'TA001');
 const added=await f.call('owner-sub',add);const guest=added.users[0].sub;
 const viewer=await f.call(guest,undefined,'');
 assert.equal(viewer.identity.code,'TA002');
 const changed=await f.call(guest,{type:'language',language:'ar'},'Viewers');
 assert.equal(changed.status,200);assert.equal(changed.identity.preferredLanguage,'ar');
 assert.equal((await f.call(guest,undefined,'Viewers')).identity.preferredLanguage,'ar');
 assert.equal((await f.call('owner-sub')).identity.preferredLanguage,'en');
 assert.equal((await f.call(guest,{type:'language',language:'en',sub:'owner-sub'},'Viewers')).status,400);
 assert.equal((await f.call(guest,{type:'language',language:'de'},'Viewers')).status,400);
 assert.equal((await f.call('owner-sub',{type:'language',language:'ar'})).identity.preferredLanguage,'ar');
});

test('simultaneous invitation writes never send before committing unique codes',async()=>{
 const f=fixture();await f.call('owner-sub');
 const first={...add,email:'a@example.com'},second={...add,email:'b@example.com',role:'FinanceOfficer'};
 const responses=await Promise.all([f.call('owner-sub',first),f.call('owner-sub',second)]);
 assert.deepEqual(responses.map(x=>x.status).sort(),[200,409]);assert.equal(f.invitations(),1);
 const retry=await f.call('owner-sub',responses[0].status===409?first:second);
 assert.deepEqual(retry.users.map((u:any)=>u.code).sort(),['TA002','TA003']);
 assert.equal(f.invitations(),2);
});

test('concurrent first logins retry allocation against fresh revisions',async()=>{
 const f=fixture();
 f.seed({...initialDocument(),users:['FinanceLead','Operations1','Operations2'].map((role,i)=>({role,sub:'legacy'+(i+1),name:role,email:i+'@example.org'}))});
 const views=await Promise.all(['legacy1','legacy2','legacy3'].map(sub=>f.call(sub,undefined,'Viewers')));
 assert.ok(views.every(v=>v.status===200));assert.equal(new Set(views.map(v=>v.identity.code)).size,3);
 const owner=await f.call('owner-sub');assert.equal(owner.identity.code,'TA001');
});

test('directory-only mode blocks unknown legacy groups and permits the verified owner',async()=>{
 const f=fixture();f.seed({...initialDocument(),directoryOnly:true});
 assert.equal((await f.call('legacy',undefined,'Admins')).status,403);
 assert.equal((await f.call('legacy',undefined,'OperationsManagers')).status,403);
 assert.equal((await f.call('owner-sub',undefined,'')).status,200);
 const saved=await f.call('owner-sub',add,'');
 assert.equal((await f.call(saved.users[0].sub,undefined,'')).status,200);
});

test('only four unique staff slots can be assigned, even before workflow activation',async()=>{
 const f=fixture();
 for(const role of ['Viewers','DeviceManagers','FinanceManagers','OperationsManagers','Owner','Admins']){
  assert.equal((await f.call('owner-sub',{...add,role})).status,400);
  assert.equal((await f.call('unmanaged',undefined,role)).status,403);
 }
 for(const role of ['FinanceLead','FinanceOfficer','Operations1','Operations2']){
  assert.equal((await f.call('owner-sub',{...add,role,email:role+'@example.com'})).status,200);
  assert.equal((await f.call('owner-sub',{...add,role})).status,400);
 }
 assert.equal((await f.call('owner-sub',{type:'activateRoleWorkflow'})).status,200);
 assert.equal((await f.call('owner-sub',{...add,role:'Viewers'})).status,400);
});

test('page access and allowed actions are saved independently for each staff account',async()=>{
 const f=fixture();
 const saved=await f.call('owner-sub',{...add,allowedPages:['Terminals'],permissions:['receive']});
 assert.equal(saved.status,200);
 const user=saved.users[0];
 const signIn=await f.call(user.sub);
 assert.deepEqual(signIn.identity.allowedPages,['Terminals']);
 assert.deepEqual(signIn.identity.permissions,['receive']);
 assert.equal((await f.call('owner-sub',{...add,type:'editUser',allowedPages:['Unknown']})).status,400);
 const edited=await f.call('owner-sub',{...add,type:'editUser',allowedPages:[],permissions:['receive']});
 assert.equal(edited.status,200);
 assert.deepEqual((await f.call(user.sub)).identity.allowedPages,[]);
 assert.equal((await f.call('owner-sub')).identity.allowedPages,undefined);
});

test('owner can replace or remove staff while preserving actor codes and revoking existing sessions',async()=>{
 const f=fixture();
 const original=(await f.call('owner-sub',add)).users[0];
 const doc=f.document();
 doc.state.requests=[{status:'pending',allocation:{stage:'preparing',preparedBy:original.sub,history:[]}}];
 f.seed(doc);
 const replace={...add,type:'editUser',sub:original.sub,email:'replacement@example.com'};
 assert.equal((await f.call(original.sub,replace)).status,403);
 const result=await f.call('owner-sub',replace);
 assert.equal(result.status,200);
 assert.equal(result.state.requests[0].allocation.stage,'requested');
 assert.equal(result.state.requests[0].allocation.preparedBy,undefined);
 const [replacement]=result.users;
 assert.notEqual(replacement.code,original.code);
 assert.equal(replacement.role,original.role);
 assert.equal((await f.call(original.sub)).status,403);
 const remove={type:'removeUser',sub:replacement.sub};
 assert.equal((await f.call(replacement.sub,remove)).status,403);
 assert.equal((await f.call('owner-sub',{...remove,sub:'owner-sub'})).status,403);
 assert.equal((await f.call('owner-sub',remove)).users.length,0);
 assert.equal((await f.call(replacement.sub)).status,403);
 assert.equal((await f.call('owner-sub',add)).users[0].code,original.code);
});

test('only the verified owner may request an email change and the confirmed identity survives address reuse',async()=>{
 const f=fixture();
 const staff=(await f.call('owner-sub',add)).users[0];
 const initial=(await f.call('owner-sub')).identity;
 const account=f.accounts.get(ownerEmail)!;
 const calls:string[][]=[];
 f.provider.lookup=async key=>f.accounts.get(key)||[...f.accounts.values()].find(a=>a.sub===key)||null;
 f.provider.requestEmailCode=async(sub,email)=>{
  assert.equal(f.document().ownerSub,initial.id);
  calls.push([sub,email]);
 };
 const email='new-owner@example.com',command={type:'requestOwnerEmailCode',email};
 assert.equal((await f.call(staff.sub,command)).status,403);
 assert.equal((await f.call('owner-sub',{...command,email:staff.email})).status,400);
 assert.equal(calls.length,0);
 assert.equal((await f.call('owner-sub',command)).identity.email,ownerEmail);
 assert.deepEqual(calls,[[initial.id,email]]);
 // Cognito changes the address after the user verifies the code.
 f.accounts.delete(ownerEmail);account.email=email;f.accounts.set(email,account);
 f.accounts.set(ownerEmail,{...account,sub:'someone-else',email:ownerEmail});
 const verified=(await f.call('owner-sub')).identity;
 assert.deepEqual(verified,{...initial,email});
 assert.equal((await f.call('someone-else')).status,403);
 assert.equal((await f.call('owner-sub',{...add,email,role:'Operations1'})).status,403);
});
