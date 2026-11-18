import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WorkspaceSession} from '../src/workspace-session';
test('delayed live response cannot overwrite a newer workspace generation',async()=>{
 const session=new WorkspaceSession();let resolve!:(v:string)=>void;let display='live';
 const pending=session.run(()=>new Promise<string>(r=>resolve=r),v=>display=v);
 session.invalidate();display='demo';resolve('old live response');assert.equal(await pending,false);assert.equal(display,'demo');
});
test('new live refresh wins over an older delayed refresh',async()=>{
 const session=new WorkspaceSession();let resolve!:(v:string)=>void;let display='';
 const old=session.run(()=>new Promise<string>(r=>resolve=r),v=>display=v);
 session.invalidate();assert.equal(await session.run(async()=>'new live state',v=>display=v),true);
 resolve('old live state');await old;assert.equal(display,'new live state');
});
