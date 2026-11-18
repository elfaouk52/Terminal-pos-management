import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {validateDevelopmentCI} from '../scripts/ci-policy.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = new URL('../.github/workflows/', import.meta.url);
const workflow = validateDevelopmentCI(
  readFileSync(new URL('ci.yml', directory), 'utf8'),
  readdirSync(directory).filter(name => /\.ya?ml$/.test(name))
);

// Run the checked-in shell steps with local npm/AWS stubs. Checkout/setup-node
// and GitHub's event/permission service are not emulated or contacted.
function fixture(t: any) {
  const home = mkdtempSync(path.join(tmpdir(), 'arrab-ci-events-'));
  t.after(() => rmSync(home, {recursive: true, force: true}));
  const bin = path.join(home, 'bin');
  mkdirSync(bin);
  const commandLog = path.join(home, 'commands.log');
  const awsLog = path.join(home, 'aws.log');
  writeFileSync(path.join(bin, 'npm'), `#!/bin/sh
printf '%s\n' "$*" >> "$CI_TEST_COMMAND_LOG"
if [ "$*" = "$CI_TEST_FAIL_COMMAND" ]; then exit 23; fi
`, {mode: 0o755});
  writeFileSync(path.join(bin, 'aws'), `#!/bin/sh
printf '%s\n' "$*" >> "$CI_TEST_AWS_LOG"
exit 97
`, {mode: 0o755});
  const env = {
    PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
    HOME: home,
    ...workflow.env,
    CI_TEST_COMMAND_LOG: commandLog,
    CI_TEST_AWS_LOG: awsLog,
    CI_TEST_FAIL_COMMAND: ''
  };
  const run = (command: string, extra: Record<string, string> = {}) => spawnSync(
    '/bin/bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', command],
    {cwd: root, env: {...env, ...extra}, encoding: 'utf8'}
  );
  const log = (file: string) => existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : [];
  return {run, commands: () => log(commandLog), aws: () => log(awsLog)};
}

function simulate(context: ReturnType<typeof fixture>, event: string, ref: string, fail = '', extra: Record<string, string> = {}) {
  assert.ok(event in workflow.on, `The checked-in workflow must handle ${event}`);
  if (event === 'pull_request') assert.ok(workflow.on.pull_request.branches.includes('main'));
  for (const step of workflow.jobs.verify.steps) {
    if (!step.run) continue; // Pinned checkout and tool installation are covered by policy tests.
    const result = context.run(step.run, {
      GITHUB_EVENT_NAME: event, GITHUB_REF: ref, CI_TEST_FAIL_COMMAND: fail, ...extra
    });
    if (result.status !== 0) return result.status;
  }
  return 0;
}

test('the AWS stub records attempted calls without contacting AWS', t => {
  const context = fixture(t);
  assert.equal(context.run('aws ci-test-sentinel').status, 97);
  assert.deepEqual(context.aws(), ['ci-test-sentinel']);
});

for (const [name, event, ref] of [
  ['pull request', 'pull_request', 'refs/pull/11/merge'],
  ['main merge push', 'push', 'refs/heads/main'],
  ['feature branch push', 'push', 'refs/heads/chore/issue-3-ci-only'],
  ['manual CI request', 'workflow_dispatch', 'refs/heads/main']
]) {
  test(`${name} runs verification with zero AWS calls`, t => {
    const context = fixture(t);
    assert.equal(simulate(context, event, ref), 0);
    assert.deepEqual(context.commands(), ['ci --ignore-scripts', 'run check', 'test', 'run build']);
    assert.deepEqual(context.aws(), []);
    assert.deepEqual(Object.keys(workflow.jobs), ['verify'], 'No job can release a passing CI run');
  });
}

test('failed tests stop before build with zero AWS calls and no release job', t => {
  const context = fixture(t);
  assert.equal(simulate(context, 'push', 'refs/heads/main', 'test'), 23);
  assert.deepEqual(context.commands(), ['ci --ignore-scripts', 'run check', 'test']);
  assert.deepEqual(context.aws(), []);
  assert.deepEqual(Object.keys(workflow.jobs), ['verify']);
});

test('injected OIDC credentials stop CI before dependency installation', t => {
  const context = fixture(t);
  assert.equal(simulate(context, 'workflow_dispatch', 'refs/heads/main', '', {
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test-value-never-log'
  }), 1);
  assert.deepEqual(context.commands(), []);
  assert.deepEqual(context.aws(), []);
});
