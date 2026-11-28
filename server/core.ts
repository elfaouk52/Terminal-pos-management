import {notifyReviewers,defaultMail} from './review-mail';
import {emptyState,applyCommand,type ManagerRole} from '../src/engine';
import {DirectoryProvider,Profile,ownerSubject,userChange,roles,prepareAccounts} from './directory';
import {permitted} from '../src/account-permissions';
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
 const users:Profile[]=doc.users||[];
 const opsRoles=['OperationsManagers','Operations1','Operations2'];
 const profile=users.find(u=>u.sub===claims.sub);
 const ownerSub=provider?await ownerSubject(provider):null;
 const isOwner=claims.sub===ownerSub;
 if(doc.directoryOnly&&!profile&&!isOwner)return result(403,{error:'Ask the owner to configure your account.'});
 const raw=claims['cognito:groups'];
 const groups=Array.isArray(raw)?raw:String(raw||'').replace(/[\[\]" ]/g,'').split(',');
 const legacy=groups.filter((g:string)=>roles.includes(g as any)&&g!=='Viewers');
 if(!profile&&!isOwner){
   if(legacy.length>1 || !groups.some((g:string)=>g==='Admins'||roles.includes(g as any)))return result(403,{error:'Ask the owner to configure your account.'});
 }
 const roleWorkflow=doc.state.roleWorkflow===true;
 const assigned=profile?.role??(!roleWorkflow?legacy[0]:undefined);
 const role:ManagerRole|null=isOwner?'Owner':opsRoles.includes(assigned)?'OperationsManagers':
   roleWorkflow?(assigned==='FinanceLead'||assigned==='FinanceOfficer'?assigned:null):
    assigned==='FinanceManagers'||assigned==='DeviceManagers'?assigned:null;
 const directory=prepareAccounts(doc,ownerSub,claims.sub);
 const identity={permissions:roleWorkflow&&!isOwner?profile?.permissions:undefined,id:claims.sub,name:profile?.name||(isOwner?'Omar Helmy':claims.username||claims.sub),code:directory.active.code,preferredLanguage:directory.active.language??'en',role,isOwner,canEdit:!!role||(!roleWorkflow&&!profile&&groups.includes('Admins'))};
 const notices=(document:any)=>visibleNotices(document.state,identity).map(entry=>({...entry,readBy:entry.readBy?.includes(identity.id)?[identity.id]:[]}));
 const view=(document:any)=>({revision:document.revision,state:{...document.state,...(roleWorkflow||document.state.roleWorkflow?{notices:notices(document)}:{})},identity,...(isOwner?{users:document.users||[]}:{})});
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
   if(roleWorkflow)return result(400,{error:'The new roles are already active.'});
   if(!['FinanceLead','FinanceOfficer'].every(role=>users.filter(u=>u.role===role).length===1)||users.filter(u=>opsRoles.includes(u.role)).length!==2)
     return result(400,{error:'Configure one Finance Lead, one Finance Officer and two Operations accounts first.'});
   if(doc.state.requests?.some(r=>r.status==='pending'&&r.command.action==='assign'))
     return result(409,{error:'Resolve pending assignments before activating the new roles.'});
   const next={...doc,...directory.snapshot(),revision:doc.revision+1,state:{...doc.state,roleWorkflow:true}};
   await store.write(next,current.etag);
   return result(200,{...view(next),message:'The new roles are active.'});
 }
 if(['addUser','editUser','inviteUser'].includes(command?.type)){
   if(!isOwner||!provider)return result(403,{error:'Only the owner can manage users.'});
   if(command.type==='inviteUser'){
     const target=users.find(u=>u.sub===command.sub);
     if(!target)return result(404,{error:'Account not found.'});
     const account=await provider.lookup(target.email);
     if(account?.sub!==target.sub||account.status!=='FORCE_CHANGE_PASSWORD')return result(400,{error:'Only pending accounts can receive another invitation.'});
     // Claim the resend before delivery so simultaneous clicks on this revision cannot both mail the user.
     const next={...doc,...directory.snapshot(),revision:doc.revision+1};
     await store.write(next,current.etag);
     try{await provider.invite(target.email);}
     catch{return result(200,{...view(next),message:'Email delivery failed. Use Resend invitation.'});}
     return result(200,{...view(next),message:'Invitation submitted.'});
   }
   if(roleWorkflow&&['DeviceManagers','FinanceManagers'].includes(command.role))return result(400,{error:'Choose an active role.'});
   if(roleWorkflow&&opsRoles.includes(command.role)&&users.filter(u=>u.email!==String(command.email).trim().toLowerCase()&&opsRoles.includes(u.role)).length>=2)
     return result(400,{error:'Only two accounts can share the Operations role.'});
   let change;try{change=await userChange(directory.profiles,command,provider)}catch(e:any){return result(400,{error:e.message})}
   change.profile.code=directory.ensure(change.profile.sub).code;
   const next={...doc,...directory.snapshot(),revision:doc.revision+1,users:[...directory.profiles.filter(u=>u.sub!==change.profile.sub),change.profile]};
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
 let state;try{state=applyCommand(doc.state,command,identity.name,identity)}catch(e:any){return result(400,{error:e.message})}
 const newNotices=(state.notices||[]).slice(0,(state.notices?.length||0)-(doc.state.notices?.length||0));
 const missingApprover=newNotices.some(entry=>['bankReview','financeReview','allocationReview','allocationReady','movementReview'].includes(entry.kind)
  &&!users.some(user=>(user.sub!==identity.id||entry.kind==='allocationReady')&&permitted(user,entry.kind==='allocationReview'&&state.requests?.find(r=>r.id===entry.requestId)?.allocation?.stage==='requested'?'prepare':'review')&&entry.roles.some(role=>role===user.role||(role==='OperationsManagers'&&opsRoles.includes(user.role)))));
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
