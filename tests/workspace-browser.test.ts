import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile,spawnSync} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {createServer} from 'node:http';
import {build} from 'esbuild';

const chrome=['google-chrome','chromium','chromium-browser'].find(name=>spawnSync(name,['--version']).status===0);
test('desktop intake and mobile Arabic service receipt in the isolated demo', {skip:!chrome?'Chrome is unavailable on this machine':false},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'arrab-ui-'));
  const server=createServer(async(req,res)=>{
    const frame=req.url?.match(/^\/\?frame=(360|412|768|900|1024)$/);
    if(frame){
      res.setHeader('Content-Type','text/html');
      res.end('<!doctype html><meta charset="utf-8"><iframe style="border:0;width:'+frame[1]+'px;height:900px" src="/?mobile&amp;width='+frame[1]+'"></iframe><script>onmessage=e=>{if(e.origin===location.origin){document.body.dataset.check=e.data.check;document.body.dataset.message=e.data.message}}</script>');
      return;
    }
    if(req.url?.startsWith('/fixture.')){const file=basename(req.url);res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(join(dir,file)));return;}
    res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fixture.css"><main id="root"></main><script src="/fixture.js"></script>');
  });
  try{
    await build({entryPoints:['tests/fixtures/workspace-browser.tsx'],bundle:true,minify:true,outfile:join(dir,'fixture.js'),loader:{'.webp':'dataurl','.svg':'dataurl','.png':'dataurl','.woff2':'dataurl','.ttf':'dataurl'},jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
    await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
    const address=server.address();assert.ok(address&&typeof address==='object');
    const failures:string[]=[];
    for(const mode of ['desktop','scanner','link','link-restricted','frame=360','frame=412','frame=768','frame=900','frame=1024']){
      const {stdout}=await promisify(execFile)(chrome!,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-gpu',
        '--user-data-dir='+join(dir,mode),'--window-size=1300,1000','--virtual-time-budget=35000','--dump-dom',
        'http://127.0.0.1:'+address.port+'/?'+mode],{timeout:45000,maxBuffer:5_000_000});
      if(!stdout.includes('data-check="passed"'))failures.push(mode+' '+(stdout.match(/data-message="([^"]+)/)?.[1]||'Browser did not finish'));
    }
    assert.deepEqual(failures,[]);
  }finally{server.close();await rm(dir,{recursive:true,force:true});}
});
