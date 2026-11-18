import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

// This check never contacts AWS and never prints credential values.
export function assertCiIsolation(env = process.env, home = homedir()) {
  const unexpected = Object.keys(env).filter(name =>
    (name.startsWith('AWS_') && name !== 'AWS_EC2_METADATA_DISABLED') ||
    name.startsWith('ACTIONS_ID_TOKEN_REQUEST_')
  );
  if (unexpected.length) {
    throw new Error(`CI must not receive AWS configuration or OIDC credentials: ${unexpected.join(', ')}`);
  }
  if (env.AWS_EC2_METADATA_DISABLED !== 'true') {
    throw new Error('CI must set AWS_EC2_METADATA_DISABLED=true to prevent instance credential discovery.');
  }
  for (const name of ['credentials', 'config']) {
    if (existsSync(path.join(home, '.aws', name))) {
      throw new Error(`CI must not have an AWS ${name} file.`);
    }
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    assertCiIsolation();
    console.log('CI isolation verified: no AWS configuration or OIDC credentials; instance metadata disabled.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
