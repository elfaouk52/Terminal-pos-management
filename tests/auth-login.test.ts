import test from 'node:test';
import assert from 'node:assert/strict';
import {initialize,passwordSignIn,answer,apiFetch,forgot,changePassword,reset,validatePassword} from '../src/auth';
test('new passwords require a letter and digit but no fixed case',()=>{
 for(const s of ['aaaaa1','AAAAA1','أبجده1'])assert.doesNotThrow(()=>validatePassword(s));
 for(const s of ['abc12','123456','abcdef','!!!!!1'])assert.throws(()=>validatePassword(s));
});
test('temporary credentials, MFA, recovery and change password',async t=>{
 const calls:any[]=[];
 t.mock.method(globalThis,'fetch',async(url:any,init:any={})=>{
 if(url==='/config.json')return Response.json({clientId:'c',region:'eu-north-1',directoryAccessVersion:1});
 if(url==='/api/state'){assert.equal(new Headers(init.headers).get('Authorization'),'Bearer example');return Response.json({})}
 const method=init.headers['X-Amz-Target'].split('.').pop(),payload=JSON.parse(init.body);calls.push([method,payload]);
 if(method==='InitiateAuth')return Response.json({Session:'first',ChallengeName:'NEW_PASSWORD_REQUIRED',ChallengeParameters:{USERNAME:'canonical'}});
 if(payload.Session==='first')return Response.json({Session:'second',ChallengeName:'SOFTWARE_TOKEN_MFA'});
 if(payload.Session==='second')return Response.json({AuthenticationResult:{AccessToken:'example',ExpiresIn:3600}});
 return Response.json({});
 });
 Object.defineProperty(globalThis,'location',{value:{href:'https://example.org/'},configurable:true});t.after(()=>{delete (globalThis as any).location});
 await initialize();const a=await passwordSignIn('user@example.org','old');const b=await answer(a!,'aaaaa1');assert.equal(await answer(b!,'123456'),null);
 assert.equal(calls[0][1].AuthParameters.PASSWORD,'old');assert.equal(calls[1][1].ChallengeResponses.USERNAME,'canonical');assert.equal(calls[2][1].ChallengeResponses.SOFTWARE_TOKEN_MFA_CODE,'123456');
 await apiFetch('/api/state');await changePassword('old','BBBBB2');await forgot('user@example.org');await reset('user@example.org','123456','aaaaa1');assert.deepEqual(calls.slice(3).map(x=>x[0]),['ChangePassword','ForgotPassword','ConfirmForgotPassword']);
});
