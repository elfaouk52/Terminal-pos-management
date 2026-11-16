import {build} from 'esbuild';import {mkdir,cp,rm} from 'node:fs/promises';
await rm('lambda',{recursive:true,force:true});await mkdir('lambda',{recursive:true});
await build({entryPoints:['server/handler.ts'],outfile:'lambda/index.mjs',bundle:true,platform:'node',target:'node22',format:'esm',banner:{js:"import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"}});
await cp('dist','lambda/public',{recursive:true});
