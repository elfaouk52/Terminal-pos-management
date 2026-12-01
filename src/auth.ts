import {approvalHash,approvalReference} from './workspace-routes';
type Config={clientId:string;domain:string;region:string};
let config:Config;let accessToken='';let expires=0;
const encode=(a:Uint8Array)=>btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function initialize(){
 const r=await fetch('/config.json');if(!r.ok)throw Error('Unable to load sign-in settings.');config=await r.json();
 const url=new URL(location.href);if(url.searchParams.has('error')){history.replaceState({},'', '/');throw Error('Sign-in was not completed. Please retry.');}
 const code=url.searchParams.get('code');
 if(code){
  const expected=sessionStorage.getItem('oauth-state'),verifier=sessionStorage.getItem('oauth-verifier');
  const target=sessionStorage.getItem('oauth-request');sessionStorage.removeItem('oauth-request');
  sessionStorage.removeItem('oauth-state');sessionStorage.removeItem('oauth-verifier');history.replaceState({},'', '/');
  if(!expected||expected!==url.searchParams.get('state')||!verifier)throw Error('Invalid sign-in session. Please sign in again.');
  const response=await fetch(config.domain+'/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:config.clientId,code,redirect_uri:location.origin+'/',code_verifier:verifier})});
  if(!response.ok)throw Error('Unable to complete sign-in. Please retry.');
  const token=await response.json();accessToken=token.access_token;expires=Date.now()+token.expires_in*1000;
  if(target)history.replaceState(null,'','/'+approvalHash(target));
 }
 return Boolean(accessToken);
}
export async function signIn(){
 const verifier=encode(crypto.getRandomValues(new Uint8Array(48))),state=encode(crypto.getRandomValues(new Uint8Array(24)));
 const target=approvalReference(location.hash);
 if(target)sessionStorage.setItem('oauth-request',target);else sessionStorage.removeItem('oauth-request');
 sessionStorage.setItem('oauth-state',state);sessionStorage.setItem('oauth-verifier',verifier);
 const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 location.assign(config.domain+'/oauth2/authorize?'+new URLSearchParams({client_id:config.clientId,response_type:'code',scope:'openid email aws.cognito.signin.user.admin',redirect_uri:location.origin+'/',state,code_challenge:challenge,code_challenge_method:'S256'}));
}
export function signOut(){accessToken='';expires=0;location.assign(config.domain+'/logout?'+new URLSearchParams({client_id:config.clientId,logout_uri:location.origin+'/'}));}
export async function apiFetch(url:string,options:RequestInit={}){
 if(!accessToken||Date.now()>=expires)throw Error('Sign in again: your session has expired. Unsaved changes have not been submitted.');
 const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+accessToken);return fetch(url,{...options,headers});
}

export const passwordRule='Use at least six characters, including a letter and a number.';
export function validateNewPassword(password:string){
 if(Array.from(password).length<6 || !/\p{L}/u.test(password) || !/[0-9]/.test(password))throw Error(passwordRule);
}
async function cognito(method:string,body:Record<string,unknown>){
 if(!config?.region || !/^[a-z]{2}-[a-z]+-\d$/.test(config.region))throw Error('Sign-in settings are unavailable.');
 const response=await fetch('https://cognito-idp.'+config.region+'.amazonaws.com/',{
  method:'POST',credentials:'omit',cache:'no-store',
  headers:{'Content-Type':'application/x-amz-json-1.1','X-Amz-Target':'AWSCognitoIdentityProviderService.'+method},
  body:JSON.stringify(body)
 });
 const data=await response.json();
 if(!response.ok){
  const code=String(data.__type||'').split('#').pop();
  const messages:Record<string,string>={
   NotAuthorizedException:'The email, password or session is incorrect.',
   UserNotFoundException:'The email, password or session is incorrect.',
   CodeMismatchException:'The verification code is incorrect.',
   ExpiredCodeException:'The verification code has expired.',
   LimitExceededException:'Too many attempts. Try again later.',
   TooManyRequestsException:'Too many attempts. Try again later.',
   PasswordResetRequiredException:'Reset your password to sign in.',
   InvalidPasswordException:passwordRule,
  };
  throw Error(messages[code]||'The request could not be completed. Try again or contact the owner.');
 }
 return data;
}
export type Challenge={name:'NEW_PASSWORD_REQUIRED'|'SOFTWARE_TOKEN_MFA'|'SMS_MFA'|'EMAIL_OTP';session:string;username:string};
function continueAuth(data:any,user:string):Challenge|null{
 if(data.AuthenticationResult?.AccessToken){
  accessToken=data.AuthenticationResult.AccessToken;
  expires=Date.now()+data.AuthenticationResult.ExpiresIn*1000;
  return null;
 }
 if(!data.Session||!['NEW_PASSWORD_REQUIRED','SOFTWARE_TOKEN_MFA','SMS_MFA','EMAIL_OTP'].includes(data.ChallengeName))
  throw Error('Continue with hosted sign-in to complete this security step.');
 return {name:data.ChallengeName,username:data.ChallengeParameters?.USER_ID_FOR_SRP||data.ChallengeParameters?.USERNAME||user,session:data.Session};
}
export async function passwordSignIn(email:string,password:string){
 const username=email.trim();
 const result=await cognito('InitiateAuth',{AuthFlow:'USER_PASSWORD_AUTH',ClientId:config.clientId,AuthParameters:{USERNAME:username,PASSWORD:password}});
 return continueAuth(result,username);
}
export async function completeChallenge(challenge:Challenge,value:string){
 const fields={NEW_PASSWORD_REQUIRED:'NEW_PASSWORD',SOFTWARE_TOKEN_MFA:'SOFTWARE_TOKEN_MFA_CODE',SMS_MFA:'SMS_MFA_CODE',EMAIL_OTP:'EMAIL_OTP_CODE'};
 if(challenge.name==='NEW_PASSWORD_REQUIRED')validateNewPassword(value);
 const result=await cognito('RespondToAuthChallenge',{ChallengeName:challenge.name,ClientId:config.clientId,Session:challenge.session,ChallengeResponses:{USERNAME:challenge.username,[fields[challenge.name]]:value}});
 return continueAuth(result,challenge.username);
}
export async function forgotPassword(email:string){
 await cognito('ForgotPassword',{ClientId:config.clientId,Username:email.trim()});
}
export async function resetPassword(email:string,code:string,password:string){
 validateNewPassword(password);
 await cognito('ConfirmForgotPassword',{ClientId:config.clientId,Username:email.trim(),ConfirmationCode:code.trim(),Password:password});
}
export async function changePassword(previous:string,next:string){
 if(!accessToken || Date.now()>=expires)throw Error('Sign in again to change your password.');
 validateNewPassword(next);
 await cognito('ChangePassword',{AccessToken:accessToken,PreviousPassword:previous,ProposedPassword:next});
}

export async function verifyLoginEmail(code:string){
 await cognito('VerifyUserAttribute',{AccessToken:accessToken,AttributeName:'email',Code:code.trim()});
}
