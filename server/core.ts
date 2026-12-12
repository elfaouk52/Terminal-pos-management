import {notifyReviewers,defaultMail} from './review-mail';
import {emptyState,applyCommand,type ManagerRole} from '../src/engine';
import {DirectoryProvider,Profile,verifiedOwner,userChange,prepareAccounts} from './directory';
import {canProcessRequest,isStaffRole,permitted} from '../src/account-permissions';
import {visibleNotices} from '../src/workflow-rules';
export type Store={read:()=>Promise<{document:any;etag?:string}>;write:(document:any,etag?:string)=>Promise<void>};
const result=(statusCode:number,value:any)=>({statusCode,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(value)});
export async function handleState(event:any,store:Store,provider?:DirectoryProvider,mail=defaultMail){
 const claims=event.requestContext?.authorizer?.jwt?.claims;
 if(!claims?.sub||claims.token_use!=='access')return result(401,{error:'Sign in required'});
 const method=event.requestContext.http.method;
 if(method!=='GET'&&method!=='POST')return result(405,{error:'Method not allowed'});
 for(let attempt=0;;attempt++){
 try{
 const current=await store.read();
 const doc=current.document;
 if(doc.maintenanceReset?.status==='running')return result(423,{error:'Workspace reset is in progress'});
 const owner=provider?await verifiedOwner(provider,doc.ownerSub):null;
 const ownerSub=owner?.sub??null;
 const isOwner=claims.sub===ownerSub;
 const directory=prepareAccounts(doc,ownerSub,claims.sub);
 const users=directory.profiles;
 const profile=users.find(user=>user.sub===claims.sub);
 if(!isOwner&&!isStaffRole(profile?.role))return result(403,{error:'Ask the owner to configure your account.'});
 const opsRoles=['Operations1','Operations2'];
 const roleWorkflow=doc.state.roleWorkflow===true||users.some(user=>isStaffRole(user.role));
 const currentState=roleWorkflow?{...doc.state,roleWorkflow:true}:doc.state;
 const role:ManagerRole=isOwner?'Owner':opsRoles.includes(profile.role)?'OperationsManagers':profile.role as ManagerRole;
 const identity={staffRole:isOwner?'Owner':profile.role,email:isOwner?owner.email:profile.email,allowedPages:isOwner?undefined:profile.allowedPages,permissions:isOwner?undefined:profile.permissions,id:claims.sub,name:profile?.name||(isOwner?'Omar Helmy':claims.username||claims.sub),code:directory.active.code,preferredLanguage:directory.active.language??'en',role,isOwner,canEdit:true};
 const notices=(document:any)=>visibleNotices(document.state,identity).map(entry=>({...entry,readBy:entry.readBy?.includes(identity.id)?[identity.id]:[]}));
 const view=(document:any)=>({revision:document.revision,state:{...document.state,...(roleWorkflow||document.state.roleWorkflow?{roleWorkflow:true,notices:notices(document)}:{})},identity,...(isOwner?{users:document.users||[]}:{})});
 if(method==='GET'){
   if(event.queryStringParameters?.view==='notifications')return result(200,{unread:notices(doc).filter(entry=>!entry.readBy?.length).length});
   if(!directory.changed)return result(200,view(doc));
   const next={...doc,...directory.snapshot(),revision:doc.revision+1};
   await store.write(next,current.etag);
   return result(200,view(next));
 }
 const rawBody=event.isBase64Encoded?Buffer.from(event.body||'','base64').toString('utf8'):event.body||'';
 if(Buffer.byteLength(rawBody)>500000)return result(413,{error:'Request too large'});
 let body:any;try{body=JSON.parse(rawBody)}catch{return result(400,{error:'Invalid JSON'})}
 const command=body?.command;
 if(!identity.canEdit&&command?.type!=='language')return result(403,{error:'Your account has view-only access.'});
 if(!Number.isSafeInteger(body?.revision)||body.revision!==doc.revision)return result(409,{error:'Workspace changed. Refresh and retry.'});
 if(command?.type==='requestOwnerEmailCode'){
   if(!isOwner)return result(403,{error:'Only the owner can change this email.'});
   if(!provider?.requestEmailCode)return result(503,{error:'Email change is unavailable.'});
   const email=typeof command.email==='string'?command.email.trim().toLowerCase():'';
   if(email.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||email===owner.email.toLowerCase())
     return result(400,{error:'Enter a different valid email address.'});
   if(users.some(user=>user.email.toLowerCase()===email)||await provider.lookup(email))
     return result(400,{error:'This email is already in use.'});
   // Persist the verified subject before Cognito can issue a code or change the login.
   const next={...doc,...directory.snapshot(),ownerSub,revision:doc.revision+1};
   await store.write(next,current.etag);
   await provider.requestEmailCode(ownerSub,email);
   return result(200,{...view(next),message:'Verification code sent.'});
 }
 if(command?.type==='language'){
   if(!['en','ar'].includes(command.language)||Object.keys(command).some(key=>!['type','language'].includes(key)))return result(400,{error:'Select English or Arabic for your own account.'});
   directory.active.language=command.language;
   identity.preferredLanguage=command.language;
   const next={...doc,...directory.snapshot(),revision:doc.revision+1};
   await store.write(next,current.etag);
   return result(200,view(next));
 }
 if(command?.type==='activateRoleWorkflow'){
   if(!isOwner)return result(403,{error:'Only the owner can manage users.'});
   if(doc.state.roleWorkflow)return result(400,{error:'The new roles are already active.'});
   if(!['FinanceLead','FinanceOfficer'].every(role=>users.filter(u=>u.role===role).length===1)||users.filter(u=>opsRoles.includes(u.role)).length!==2)
     return result(400,{error:'Configure one Finance Lead, one Finance Officer and two Operations accounts first.'});
   if(doc.state.requests?.some(r=>r.status==='pending'&&r.command.action==='assign'))
     return result(409,{error:'Resolve pending assignments before activating the new roles.'});
   const next={...doc,...directory.snapshot(),revision:doc.revision+1,state:{...doc.state,roleWorkflow:true}};
   await store.write(next,current.etag);
   return result(200,{...view(next),message:'The new roles are active.'});
 }
 if(['addUser','editUser','removeUser','inviteUser'].includes(command?.type)){
   if(!isOwner||!provider)return result(403,{error:'Only the owner can manage users.'});
   const target=users.find(user=>user.sub===command.sub);
   if(command.sub===ownerSub||typeof command.email==='string'&&command.email.trim().toLowerCase()===owner.email.toLowerCase())return result(403,{error:'Only staff accounts can be changed.'});
   // Return an unfinished scan to the Finance queue if its preparer loses the role.
   function releasePreparation(sub:string){
     for(const request of doc.state.requests||[]){
       const a=request.allocation;
       if(request.status!=='pending'||a?.stage!=='preparing'||a.preparedBy!==sub)continue;
       delete a.preparedBy;
       a.stage='requested';
       a.history.push({stage:'requested',actor:identity.name,actorId:identity.id,actorCode:identity.code,
         role:identity.role,at:new Date().toISOString(),reason:'Staff account changed'});
     }
   }
   if(command.type==='removeUser'){
     if(!target)return result(404,{error:'Account not found.'});
     releasePreparation(target.sub);
     const next={...doc,...directory.snapshot(),revision:doc.revision+1,users:users.filter(u=>u.sub!==target.sub)};
     await store.write(next,current.etag);
     return result(200,{...view(next),message:'User removed from workspace.'});
   }
   if(command.type==='inviteUser'){
     if(!target||!isStaffRole(target.role))return result(404,{error:'Account not found.'});
     const account=await provider.lookup(target.email);
     if(account?.sub!==target.sub||account.status!=='FORCE_CHANGE_PASSWORD')return result(400,{error:'Only pending accounts can receive another invitation.'});
     // Claim the resend before delivery so simultaneous clicks on this revision cannot both mail the user.
     const next={...doc,...directory.snapshot(),revision:doc.revision+1};
     await store.write(next,current.etag);
     try{await provider.invite(target.email);}
     catch{return result(200,{...view(next),message:'Email delivery failed. Use Resend invitation.'});}
     return result(200,{...view(next),message:'Invitation submitted.'});
   }
   let change;try{change=await userChange(directory.profiles,command,provider)}catch(e:any){return result(400,{error:e.message})}
   change.profile.code=directory.ensure(change.profile.sub).code;
   const previous=command.type==='editUser'?(target||users.find(u=>u.sub===change.profile.sub)):undefined;
   if(previous&&(previous.sub!==change.profile.sub||!['FinanceLead','FinanceOfficer'].includes(change.profile.role)||!canProcessRequest(change.profile,'prepare')))
     releasePreparation(previous.sub);
   const next={...doc,...directory.snapshot(),revision:doc.revision+1,users:[...users.filter(u=>u.sub!==change.profile.sub&&u.sub!==previous?.sub),change.profile]};
   await store.write(next,current.etag);
   if(change.invite){
     try{await provider.invite(change.profile.email)}catch{return result(200,{...view(next),message:'Account saved. Email delivery failed. Use Resend invitation.'})}
   }
   return result(200,{...view(next),message:change.invite?'Account saved and invitation submitted.':'Account saved.'});
 }
 if(command?.type==='notifyReviewers'){
   if(roleWorkflow)return result(400,{error:'Workflow notifications are sent in the application.'});
   const notice=await notifyReviewers({doc:{...doc,...directory.snapshot()},etag:current.etag,store,identity,command,view,mail,context:event.requestContext});
   return result(notice.status,notice.value);
 }
 if(!roleWorkflow&&!isOwner&&(!['approve','reject'].includes(command?.type)||!permitted(identity,'review')))
   return result(403,{error:'Activate the new roles first'});
 let state;try{state=applyCommand(currentState,command,identity.name,identity)}catch(e:any){return result(400,{error:e.message})}
 const newNotices=(state.notices||[]).slice(0,(state.notices?.length||0)-(doc.state.notices?.length||0));
 const missingApprover=newNotices.some(entry=>{
  if(!['bankReview','financeReview','allocationReview','allocationReady','movementReview'].includes(entry.kind))return false;
  const request=state.requests?.find(item=>item.id===entry.requestId);
  const action=entry.kind==='allocationReview'&&request?.allocation?.stage==='requested'?'prepare':'review';
  if(entry.roles.includes('Owner'))return !ownerSub||ownerSub===identity.id;
  return !users.some(user=>(user.sub!==identity.id||entry.kind==='allocationReady')
   &&canProcessRequest(user,action)
   &&entry.roles.some(role=>role===user.role||(role==='OperationsManagers'&&opsRoles.includes(user.role))));
 });
 if(missingApprover)return result(409,{error:'Configure the designated approver first.'});
 const document={...doc,...directory.snapshot(),revision:doc.revision+1,state};
 if(Buffer.byteLength(JSON.stringify(document))>3500000)return result(413,{error:'Pilot storage limit reached. Export records and contact your administrator.'});
 await store.write(document,current.etag);return result(200,view(document));
 }catch(e:any){
   if([409,412].includes(e.$metadata?.httpStatusCode)){
     if(method==='GET'&&attempt<4)continue;
     return result(409,{error:'Concurrent update. Refresh and retry.'});
   }
   return result(503,{error:'Workspace or account service unavailable. Refresh to check the current state.'});
 }
 }
}
export const initialDocument=()=>({revision:0,state:emptyState()});
