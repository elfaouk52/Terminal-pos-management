import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {assertCiIsolation} from '../scripts/assert-ci-isolation.mjs';

const isolated = {AWS_EC2_METADATA_DISABLED: 'true'};
const guard = new URL('../scripts/assert-ci-isolation.mjs', import.meta.url);

test('credential-free CI is accepted without contacting AWS', t => {
  const home = mkdtempSync(path.join(tmpdir(), 'arrab-ci-'));
  t.after(() => rmSync(home, {recursive: true, force: true}));
  assert.doesNotThrow(() => assertCiIsolation(isolated, home));
});

test('AWS and OIDC credential sources fail closed without exposing their values', t => {
  const home = mkdtempSync(path.join(tmpdir(), 'arrab-ci-'));
  t.after(() => rmSync(home, {recursive: true, force: true}));
  const sources = [
    'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN',
    'AWS_PROFILE', 'AWS_CONFIG_FILE', 'AWS_SHARED_CREDENTIALS_FILE',
    'AWS_WEB_IDENTITY_TOKEN_FILE', 'AWS_ROLE_ARN',
    'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI', 'AWS_CONTAINER_CREDENTIALS_FULL_URI',
    'ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_URL'
  ];
  for (const name of sources) {
    assert.throws(() => assertCiIsolation({...isolated, [name]: 'test-value-never-log'}, home), error => {
      assert.ok(error instanceof Error);
      assert.match(error.message, new RegExp(name));
      assert.doesNotMatch(error.message, /test-value-never-log/);
      return true;
    });
  }
  // Even an empty binding indicates an unexpected credential source.
  assert.throws(() => assertCiIsolation({...isolated, AWS_ACCESS_KEY_ID: ''}, home));
});

test('instance metadata credential discovery must be explicitly disabled', t => {
  const home = mkdtempSync(path.join(tmpdir(), 'arrab-ci-'));
  t.after(() => rmSync(home, {recursive: true, force: true}));
  for (const value of [undefined, '', 'false']) {
    assert.throws(() => assertCiIsolation({AWS_EC2_METADATA_DISABLED: value}, home), /metadata|METADATA/);
  }
});

for (const name of ['credentials', 'config']) {
  test(`an AWS ${name} file prevents CI from continuing`, t => {
    const home = mkdtempSync(path.join(tmpdir(), 'arrab-ci-'));
    t.after(() => rmSync(home, {recursive: true, force: true}));
    mkdirSync(path.join(home, '.aws'));
    writeFileSync(path.join(home, '.aws', name), '[test]\n');
    assert.throws(() => assertCiIsolation(isolated, home), new RegExp(name));
  });
}

test('the executable guard exits nonzero before CI commands when credentials are injected', t => {
  const home = mkdtempSync(path.join(tmpdir(), 'arrab-ci-'));
  t.after(() => rmSync(home, {recursive: true, force: true}));
  const clean = spawnSync(process.execPath, [guard.pathname], {env: {...isolated, HOME: home}, encoding: 'utf8'});
  assert.equal(clean.status, 0, clean.stderr);
  const unsafe = spawnSync(process.execPath, [guard.pathname], {
    env: {...isolated, HOME: home, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test-value-never-log'}, encoding: 'utf8'
  });
  assert.equal(unsafe.status, 1);
  assert.match(unsafe.stderr, /ACTIONS_ID_TOKEN_REQUEST_TOKEN/);
  assert.doesNotMatch(unsafe.stderr, /test-value-never-log/);
});
