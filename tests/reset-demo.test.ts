import {test} from 'node:test';
import {execFileSync} from 'node:child_process';

test('one-time pilot reset snapshot and recovery',()=>{
  execFileSync('python3',['tests/test_reset_demo.py'],{stdio:'pipe',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
});
