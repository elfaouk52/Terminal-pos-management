import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parse,stringify} from 'yaml';
import {validateDevelopmentCI,validateVerificationScripts} from '../scripts/ci-policy.mjs';
const dir=new URL('../.github/workflows/',import.meta.url);
const files=readdirSync(dir).filter(x=>/\.ya?ml$/.test(x));
const source=readFileSync(new URL('ci.yml',dir),'utf8');
const mutate=fn=>{const w=parse(source);fn(w);return stringify(w)};
test('repository workflows permit development verification only',()=>{
 const w=validateDevelopmentCI(source,files);
 assert.equal(w.jobs.verify.steps.length,8);
 validateVerificationScripts(JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).scripts);
});
const cases={
 'OIDC permission':w=>{w.permissions['id-token']='write'},
 'job permission escalation':w=>{w.jobs.verify.permissions={'id-token':'write'}},
 'AWS credentials step':w=>{w.jobs.verify.steps.push({uses:'aws-actions/configure-aws-credentials@anything'})},
 'deployment shell command':w=>{w.jobs.verify.steps.push({run:'bash scripts/deploy-code.sh'})},
 'hidden shell command':w=>{w.jobs.verify.steps.at(-1).run+=' && aws lambda update-function-code'},
 'secret environment':w=>{w.env={AWS_ACCESS_KEY_ID:'${{ secrets.AWS_ACCESS_KEY_ID }}'}},
 'step secret environment':w=>{w.jobs.verify.steps.at(-1).env={TOKEN:'${{ secrets.TOKEN }}'}},
 'production environment':w=>{w.jobs.verify.environment='production'},
 'extra deploy job':w=>{w.jobs.deploy={'runs-on':'ubuntu-latest',steps:[]}},
 'self-hosted runner':w=>{w.jobs.verify['runs-on']='self-hosted'},
 'privileged PR trigger':w=>{w.on.pull_request_target={}},
 'workflow_run trigger':w=>{w.on.workflow_run={workflows:['CI'],types:['completed']}},
 'release trigger':w=>{w.on.release={types:['published']}},
 'schedule trigger':w=>{w.on.schedule=[{cron:'0 * * * *'}]},
 'ignore failing tests':w=>{w.jobs.verify.steps.find(s=>s.run==='npm test')['continue-on-error']=true},
 'persistent checkout credentials':w=>{w.jobs.verify.steps[0].with['persist-credentials']=true},
 'automatic cancellation of existing runs':w=>{w.concurrency['cancel-in-progress']=true},
 'enabled instance metadata credentials':w=>{w.env.AWS_EC2_METADATA_DISABLED='false'},
 'a conditional credential guard':w=>{w.jobs.verify.steps[2].if='false'},
 'an ignored credential guard failure':w=>{w.jobs.verify.steps[2]['continue-on-error']=true},
 'install before credential isolation':w=>{[w.jobs.verify.steps[2],w.jobs.verify.steps[3]]=[w.jobs.verify.steps[3],w.jobs.verify.steps[2]]}
};
for(const [name,change] of Object.entries(cases))test(`policy rejects ${name}`,()=>assert.throws(()=>validateDevelopmentCI(mutate(change),files)));
test('additional legacy workflow is rejected',()=>assert.throws(()=>validateDevelopmentCI(source,[...files,'deploy.yml'])));
test('duplicate YAML permissions keys are rejected',()=>assert.throws(()=>validateDevelopmentCI(source+'\npermissions: write-all\n',files)));
test('verification commands reject indirect deployment through npm lifecycle hooks',()=>{
 const scripts=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).scripts;
 for(const hook of ['precheck','postcheck','pretest','posttest','prebuild','postbuild']) {
  assert.throws(()=>validateVerificationScripts({...scripts,[hook]:'bash scripts/deploy-code.sh'}));
 }
 assert.throws(()=>validateVerificationScripts({...scripts,build:'vite build && bash deploy.sh'}));
});
