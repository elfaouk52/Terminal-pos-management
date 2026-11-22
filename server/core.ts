import {emptyState,applyCommand} from '../src/engine';
import {DirectoryProvider,Profile,ownerSubject,userChange,roles} from './directory';
import {notifyReviewers, defaultMail} from './review-mail';
export type Store={read:()=>Promise<{document:any;etag?:string}>;write:(document:any,etag?:string)=>Promise<void>};
const result=(statusCode:number,value:any)=>({statusCode,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(value)});
export async function handleState(event:any,store:Store,provider?:DirectoryProvider,mail=defaultMail){
 const claims=event.requestContext?.authorizer?.jwt?.claims;
 if(!claims?.sub||claims.token_use!=='access')return result(401,{error:'Sign in required'});
 const method=event.requestContext.http.method;
 if(method!=='GET'&&method!=='POST')return result(405,{error:'Method not allowed'});
 try{
 const current=await store.read();
 const doc=current.document,users:Profile[]=doc.users||[];
 const profile=users.find(u=>u.sub===claims.sub);
 const isOwner=!!provider && claims.sub===await ownerSubject(provider);
 const raw=claims['cognito:groups'];
 const groups=Array.isArray(raw)?raw:String(raw||'').replace(/[\[\]" ]/g,'').split(',');
 const legacy=groups.filter((g:string)=>roles.includes(g as any)&&g!=='Viewers');
 if(!profile&&!isOwner){
   if(legacy.length>1 || !groups.some((g:string)=>g==='Admins'||roles.includes(g as any)))return result(403,{error:'Ask the owner to configure your account.'});
 }
 const role=isOwner?'Owner':profile?(profile.role==='Viewers'?null:profile.role):legacy[0]||null;
 const identity={id:claims.sub,name:profile?.name||(isOwner?'Omar Helmy':claims.username||claims.sub),code:'USR-'+claims.sub,role,isOwner,canEdit:!!role||isOwner||(!profile&&groups.includes('Admins'))};
 const view=(document:any)=>({revision:document.revision,state:document.state,identity,...(isOwner?{users:document.users||[]}:{})});
 if(method==='GET')return result(200,view(doc));
 if(!identity.canEdit)return result(403,{error:'Your account has view-only access.'});
 const rawBody=event.isBase64Encoded?Buffer.from(event.body||'','base64').toString('utf8'):event.body||'';
 if(Buffer.byteLength(rawBody)>500000)return result(413,{error:'Request too large'});
 let body:any;try{body=JSON.parse(rawBody)}catch{return result(400,{error:'Invalid JSON'})}
 if(!Number.isSafeInteger(body?.revision)||body.revision!==doc.revision)return result(409,{error:'Workspace changed. Refresh and retry.'});
 const command=body.command;
 if(command?.type==='notifyReviewers') {
   const notice=await notifyReviewers({doc,etag:current.etag,store,identity,command,view,mail,context:event.requestContext});
   return result(notice.status,notice.value);
 }
 if(['addUser','editUser','inviteUser'].includes(command?.type)){
   if(!isOwner||!provider)return result(403,{error:'Only the owner can manage users.'});
   if(command.type==='inviteUser'){
     const target=users.find(u=>u.sub===command.sub);
     if(!target)return result(404,{error:'Account not found.'});
     const account=await provider.lookup(target.email);
     if(account?.sub!==target.sub||account.status!=='FORCE_CHANGE_PASSWORD')return result(400,{error:'Only pending accounts can receive another invitation.'});
     await provider.invite(target.email);return result(200,{...view(doc),message:'Invitation submitted.'});
   }
   let change;try{change=await userChange(users,command,provider)}catch(e:any){return result(400,{error:e.message})}
   const next={...doc,revision:doc.revision+1,users:[...users.filter(u=>u.sub!==change.profile.sub),change.profile]};
   await store.write(next,current.etag);
   if(change.invite){
     try{await provider.invite(change.profile.email)}catch{return result(200,{...view(next),message:'Account saved. Email delivery failed. Use Resend invitation.'})}
   }
   return result(200,{...view(next),message:change.invite?'Account saved and invitation submitted.':'Account saved.'});
 }
 let state;try{state=applyCommand(doc.state,command,identity.name,identity)}catch(e:any){return result(400,{error:e.message})}
 const document={...doc,revision:doc.revision+1,state};
 if(Buffer.byteLength(JSON.stringify(document))>3500000)return result(413,{error:'Pilot storage limit reached. Export records and contact your administrator.'});
 await store.write(document,current.etag);return result(200,view(document));
 }catch(e:any){if([409,412].includes(e.$metadata?.httpStatusCode))return result(409,{error:'Concurrent update. Refresh and retry.'});return result(503,{error:'Workspace or account service unavailable. Refresh to check the current state.'})}
}
export const initialDocument=()=>({revision:0,state:emptyState()});
