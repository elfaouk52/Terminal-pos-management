import assert from 'node:assert/strict';
import {parseDocument} from 'yaml';

// Stage-one policy: there is deliberately no production workflow yet.
// A future release workflow requires a separately reviewed policy revision.
export function validateDevelopmentCI(text, filenames) {
  assert.deepEqual([...filenames].sort(), ['ci.yml'], 'Unexpected workflow: review its execution privileges');
  const document=parseDocument(text, {uniqueKeys:true});
  assert.equal(document.errors.length,0,'Invalid or duplicate YAML keys');
  const workflow=document.toJS();
  const keys=(value,allowed)=>assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k)), 'Unexpected workflow capability');
  keys(workflow,['name','on','permissions','concurrency','env','jobs']);
  assert.deepEqual(workflow.on,{push:null,pull_request:{branches:['main']},workflow_dispatch:null},'Only development events are permitted');
  assert.deepEqual(workflow.permissions,{contents:'read'},'CI must not request write or OIDC permissions');
  assert.deepEqual(workflow.concurrency,{group:'ci-${{ github.workflow }}-${{ github.ref }}','cancel-in-progress':false});
  assert.deepEqual(workflow.env,{AWS_EC2_METADATA_DISABLED:'true'},'Disable metadata credentials without injecting AWS configuration');
  assert.deepEqual(Object.keys(workflow.jobs),['verify'],'No deploy or reusable workflow jobs permitted');
  const job=workflow.jobs.verify;
  keys(job,['runs-on','timeout-minutes','steps']);
  assert.equal(job['runs-on'],'ubuntu-latest','Use an isolated GitHub-hosted runner');
  assert.equal(job['timeout-minutes'],15);
  assert.deepEqual(job.steps.slice(0,2),[
    {uses:'actions/checkout@11d5960a326750d5838078e36cf38b85af677262',with:{'persist-credentials':false}},
    {uses:'actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020',with:{'node-version':'22',cache:'npm'}}
  ],'Only pinned checkout and Node setup actions are permitted');
  assert.deepEqual(job.steps.slice(2),[
    {run:'node scripts/assert-ci-isolation.mjs'},
    {run:'npm ci --ignore-scripts'},
    {run:'node --test tests/ci-policy.test.mjs'},
    {run:'npm run check'},
    {run:'npm test'},
    {run:'npm run build'}
  ],'Only verification commands are permitted, in order, without overrides');
  return workflow;
}

export function validateVerificationScripts(scripts) {
  // npm ci ignores lifecycle hooks; subsequent npm commands must not acquire
  // pre/post hooks or silently invoke a deployment helper.
  assert.deepEqual(scripts, {
    build:'vite build && node build.mjs',
    test:'node --import tsx --test tests/*.test.ts',
    check:'tsc --noEmit'
  }, 'Verification scripts and lifecycle hooks require explicit security review');
}
