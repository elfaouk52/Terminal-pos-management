type Config={clientId:string;domain:string};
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
  const token=await response.json();accessToken=token.access_token;expires=Date.now()+token.expires_in*1000;
 }
 return Boolean(accessToken);
}
export async function signIn(){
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
