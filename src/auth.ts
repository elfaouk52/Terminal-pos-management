type Config={clientId:string;domain:string;region:string;directoryAccessVersion:number};
let config:Config;let accessToken='';let expires=0;
const encode=(a:Uint8Array)=>btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function initialize(){
 const r=await fetch('/config.json');if(!r.ok)throw Error('Unable to load sign-in settings.');config=await r.json();
 const url=new URL(location.href);if(url.searchParams.has('error')){history.replaceState({},'', '/');throw Error('Sign-in was not completed. Please retry.');}
 const code=url.searchParams.get('code');
 if(code){
  const expected=sessionStorage.getItem('oauth-state'),verifier=sessionStorage.getItem('oauth-verifier');
  sessionStorage.removeItem('oauth-state');sessionStorage.removeItem('oauth-verifier');history.replaceState({},'', '/');
  if(!expected||expected!==url.searchParams.get('state')||!verifier)throw Error('Invalid sign-in session. Please sign in again.');
  const response=await fetch(config.domain+'/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:config.clientId,code,redirect_uri:location.origin+'/',code_verifier:verifier})});
  if(!response.ok)throw Error('Unable to complete sign-in. Please retry.');
  const view=sessionStorage.getItem('pos-return-view');sessionStorage.removeItem('pos-return-view');if(view==='approvals')history.replaceState({},'','/?view=approvals');const token=await response.json();accessToken=token.access_token;expires=Date.now()+token.expires_in*1000;
 }
 return Boolean(accessToken);
}
export async function signIn(){
 sessionStorage.setItem('pos-return-view',new URL(location.href).searchParams.get('view')==='approvals'?'approvals':'');
 const verifier=encode(crypto.getRandomValues(new Uint8Array(48))),state=encode(crypto.getRandomValues(new Uint8Array(24)));
 sessionStorage.setItem('oauth-state',state);sessionStorage.setItem('oauth-verifier',verifier);
 const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 location.assign(config.domain+'/oauth2/authorize?'+new URLSearchParams({client_id:config.clientId,response_type:'code',scope:'openid email',redirect_uri:location.origin+'/',state,code_challenge:challenge,code_challenge_method:'S256'}));
}
export function signOut(){accessToken='';expires=0;location.assign(config.domain+'/logout?'+new URLSearchParams({client_id:config.clientId,logout_uri:location.origin+'/'}));}
export async function apiFetch(url:string,options:RequestInit={}){
 if(!accessToken||Date.now()>=expires)throw Error('Sign in again: your session has expired. Unsaved changes have not been submitted.');
 const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+accessToken);return fetch(url,{...options,headers});
}

export function validatePassword(value:string){
 if([...value].length<6||!/\p{L}/u.test(value)||!/[0-9]/.test(value))throw Error('policy');
}
async function call(operation:string,input:Record<string,unknown>){
 if(config?.directoryAccessVersion!==1||!/^[a-z]{2}-[a-z]+-\d$/.test(config.region))throw Error('config');
 const response=await fetch('https://cognito-idp.'+config.region+'.amazonaws.com/',{
  method:'POST',credentials:'omit',cache:'no-store', headers:{'Content-Type':'application/x-amz-json-1.1','X-Amz-Target':'AWSCognitoIdentityProviderService.'+operation},
  body:JSON.stringify(input)
 });
 const data=await response.json();if(!response.ok)throw Error(String(data.__type||'error').split('#').pop());return data;
}
export type Challenge={name:string; session:string; username:string};
function advance(result:any,username:string):Challenge|null{
 if(result.AuthenticationResult?.AccessToken){accessToken=result.AuthenticationResult.AccessToken;expires=Date.now()+1000*result.AuthenticationResult.ExpiresIn;return null}
 if(!result.Session||!['NEW_PASSWORD_REQUIRED','SMS_MFA','SOFTWARE_TOKEN_MFA','EMAIL_OTP'].includes(result.ChallengeName))throw Error('hosted');
 return {name:result.ChallengeName,session:result.Session,username:result.ChallengeParameters?.USER_ID_FOR_SRP||result.ChallengeParameters?.USERNAME||username};
}
export async function passwordSignIn(username:string,password:string){
 const data=await call('InitiateAuth',{ClientId:config?.clientId,AuthFlow:'USER_PASSWORD_AUTH',AuthParameters:{USERNAME:username,PASSWORD:password}});return advance(data,username);
}
export async function answer(challenge:Challenge,value:string){
 const fields:Record<string,string>={NEW_PASSWORD_REQUIRED:'NEW_PASSWORD',SMS_MFA:'SMS_MFA_CODE',SOFTWARE_TOKEN_MFA:'SOFTWARE_TOKEN_MFA_CODE',EMAIL_OTP:'EMAIL_OTP_CODE'};
 if(challenge.name==='NEW_PASSWORD_REQUIRED')validatePassword(value);
 const data=await call('RespondToAuthChallenge',{ClientId:config.clientId,Session:challenge.session,ChallengeName:challenge.name,ChallengeResponses:{USERNAME:challenge.username,[fields[challenge.name]]:value}});return advance(data,challenge.username);
}
export async function forgot(username:string){await call('ForgotPassword',{ClientId:config?.clientId,Username:username})}
export async function reset(username:string,code:string,password:string){validatePassword(password);await call('ConfirmForgotPassword',{ClientId:config?.clientId,Username:username,ConfirmationCode:code,Password:password})}
export async function changePassword(previous:string,next:string){if(!accessToken||Date.now()>=expires)throw Error('expired');validatePassword(next);await call('ChangePassword',{AccessToken:accessToken,PreviousPassword:previous,ProposedPassword:next})}
