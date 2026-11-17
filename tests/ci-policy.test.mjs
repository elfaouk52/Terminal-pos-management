import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parse,stringify} from 'yaml';
import {validateDevelopmentCI} from '../scripts/ci-policy.mjs';
const dir=new URL('../.github/workflows/',import.meta.url);
const files=readdirSync(dir).filter(x=>/\.ya?ml$/.test(x));
const source=readFileSync(new URL('ci.yml',dir),'utf8');
const mutate=fn=>{const w=parse(source);fn(w);return stringify(w)};
test('repository workflows permit development verification only',()=>{
 const w=validateDevelopmentCI(source,files);
 assert.equal(w.jobs.verify.steps.length,7);
});
const cases={
 'OIDC permission':w=>{w.permissions['id-token']='write'},
 'job permission escalation':w=>{w.jobs.verify.permissions={'id-token':'write'}},
 'AWS credentials step':w=>{w.jobs.verify.steps.push({uses:'aws-actions/configure-aws-credentials@anything'})},
 'deployment shell command':w=>{w.jobs.verify.steps.push({run:'bash scripts/deploy-code.sh'})},
 'hidden shell command':w=>{w.jobs.verify.steps[6].run+=' && aws lambda update-function-code'},
 'secret environment':w=>{w.env={AWS_ACCESS_KEY_ID:'${{ secrets.AWS_ACCESS_KEY_ID }}'}},
 'step secret environment':w=>{w.jobs.verify.steps[6].env={TOKEN:'${{ secrets.TOKEN }}'}},
 'production environment':w=>{w.jobs.verify.environment='production'},
 'extra deploy job':w=>{w.jobs.deploy={'runs-on':'ubuntu-latest',steps:[]}},
 'self-hosted runner':w=>{w.jobs.verify['runs-on']='self-hosted'},
 'privileged PR trigger':w=>{w.on.pull_request_target={}},
 'workflow_run trigger':w=>{w.on.workflow_run={workflows:['CI'],types:['completed']}},
 'release trigger':w=>{w.on.release={types:['published']}},
 'schedule trigger':w=>{w.on.schedule=[{cron:'0 * * * *'}]},
 'ignore failing tests':w=>{w.jobs.verify.steps[5]['continue-on-error']=true},
 'persistent checkout credentials':w=>{w.jobs.verify.steps[0].with['persist-credentials']=true}
};
for(const [name,change] of Object.entries(cases))test(`policy rejects ${name}`,()=>assert.throws(()=>validateDevelopmentCI(mutate(change),files)));
test('additional legacy workflow is rejected',()=>assert.throws(()=>validateDevelopmentCI(source,[...files,'deploy.yml'])));
test('duplicate YAML permissions keys are rejected',()=>assert.throws(()=>validateDevelopmentCI(source+'\npermissions: write-all\n',files)));
