import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apiFetch,changePassword,completeChallenge,forgotPassword,initialize,passwordSignIn,resetPassword,validateNewPassword} from '../src/auth';

test('password rule accepts either letter case and optional extras',()=>{
 for(const value of ['aaaaa1','AAAAA1','Ab1!?x','أبجد١1'])assert.doesNotThrow(()=>validateNewPassword(value));
 for(const value of ['abc12','123456','abcdef','!!!!!1'])assert.throws(()=>validateNewPassword(value));
});
test('direct login, first password, MFA, change and reset use Cognito public APIs',async t=>{
 const calls:any[]=[];
 t.mock.method(globalThis,'fetch',async(url:any,init:any={})=>{
  if(url==='/config.json')return Response.json({clientId:'client',region:'eu-north-1',domain:'https://pool.example'});
  if(url==='/api/state'){assert.equal(new Headers(init.headers).get('Authorization'),'Bearer example-token');return Response.json({})}
  assert.equal(url,'https://cognito-idp.eu-north-1.amazonaws.com/');
  const method=init.headers['X-Amz-Target'].split('.').pop(),payload=JSON.parse(init.body);calls.push([method,payload]);
  if(method==='InitiateAuth')return Response.json({ChallengeName:'NEW_PASSWORD_REQUIRED',Session:'first',ChallengeParameters:{USERNAME:'canonical'}});
  if(method==='RespondToAuthChallenge'&&payload.Session==='first')return Response.json({ChallengeName:'SOFTWARE_TOKEN_MFA',Session:'second'});
  if(method==='RespondToAuthChallenge')return Response.json({AuthenticationResult:{AccessToken:'example-token',ExpiresIn:3600}});
  return Response.json({});
 });
 Object.defineProperty(globalThis,'location',{value:{href:'https://example.org/'},configurable:true});
 t.after(()=>{delete (globalThis as any).location});
 await initialize();
 const first=await passwordSignIn('person@example.org','old');
 assert.equal(calls[0][1].AuthParameters.PASSWORD,'old');
 const second=await completeChallenge(first!,'aaaaa1');
 assert.equal(calls[1][1].ChallengeResponses.USERNAME,'canonical');
 assert.equal(await completeChallenge(second!,'123456'),null);
 assert.equal(calls[2][1].ChallengeResponses.SOFTWARE_TOKEN_MFA_CODE,'123456');
 await apiFetch('/api/state');await changePassword('old','BBBBB2');await forgotPassword('person@example.org');await resetPassword('person@example.org','785321','aaaaa1');
 assert.equal(calls[3][1].AccessToken,'example-token');assert.deepEqual(calls.slice(3).map(row=>row[0]),['ChangePassword','ForgotPassword','ConfirmForgotPassword']);
});
test('direct-access token scope accepted by every protected route; hosted client can change password',()=>{
 const r=JSON.parse(readFileSync(new URL('../template.json',import.meta.url),'utf8')).Resources;
 const scopes=r.Client.Properties.AllowedOAuthScopes;
 assert.ok(scopes.includes('aws.cognito.signin.user.admin'));
 assert.ok(r.Client.Properties.ExplicitAuthFlows.includes('ALLOW_USER_PASSWORD_AUTH'));
 for(const route of Object.values(r) as any[])if(route.Properties?.AuthorizationType==='JWT')assert.ok(route.Properties.AuthorizationScopes.includes('aws.cognito.signin.user.admin'));
});
