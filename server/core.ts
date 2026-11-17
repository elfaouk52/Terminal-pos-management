import {emptyState,applyCommand} from '../src/engine';
export type Store={read:()=>Promise<{document:any;etag?:string}>;write:(document:any,etag?:string)=>Promise<void>};
const result=(statusCode:number,value:any)=>({statusCode,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(value)});
export async function handleState(event:any,store:Store){
 const claims=event.requestContext?.authorizer?.jwt?.claims;
 if(!claims?.sub||claims.token_use!=='access')return result(401,{error:'Sign in required'});
 const raw=claims['cognito:groups'];const groups=Array.isArray(raw)?raw:String(raw||'').replace(/[\[\]" ]/g,'').split(',');
 if(!groups.some((g:string)=>['Admins','Viewers','DeviceManagers','OperationsManagers'].includes(g)))return result(403,{error:'Ask your administrator to assign an access group.'});
 const method=event.requestContext.http.method;
 if(method!=='GET'&&method!=='POST')return result(405,{error:'Method not allowed'});
 const managerRoles=groups.filter((g:string)=>['DeviceManagers','OperationsManagers'].includes(g));
 if(managerRoles.length>1)return result(403,{error:'Assign exactly one manager role per account.'});
 const identity={id:claims.sub,name:claims.username||claims.sub,role:managerRoles[0]||null,canEdit:groups.includes('Admins')||managerRoles.length===1};
 if(method==='POST'&&!groups.includes('Admins')&&!identity.role)return result(403,{error:'Your account has view-only access.'});
 try{
 const current=await store.read();
 if(method==='GET')return result(200,{...current.document,identity});
 const rawBody=event.isBase64Encoded?Buffer.from(event.body||'','base64').toString('utf8'):event.body||'';
 if(Buffer.byteLength(rawBody)>500000)return result(413,{error:'Request too large'});
 let body:any;try{body=JSON.parse(rawBody)}catch{return result(400,{error:'Invalid JSON'})}
 if(!Number.isSafeInteger(body?.revision)||body.revision!==current.document.revision)return result(409,{error:'Workspace changed. Refresh and retry.'});
 let state;try{state=applyCommand(current.document.state,body.command,identity.name,identity)}catch(e:any){return result(400,{error:e.message})}
 const document={revision:body.revision+1,state};
 if(Buffer.byteLength(JSON.stringify(document))>3500000)return result(413,{error:'Pilot storage limit reached. Export records and contact your administrator.'});
 await store.write(document,current.etag);return result(200,{...document,identity});
 }catch(e:any){if([409,412].includes(e.$metadata?.httpStatusCode))return result(409,{error:'Concurrent update. Refresh and retry.'});return result(503,{error:'Storage unavailable. No save has been confirmed. Please retry.'})}
}
export const initialDocument=()=>({revision:0,state:emptyState()});

