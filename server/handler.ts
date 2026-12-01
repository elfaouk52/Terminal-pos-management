import {cognito} from './cognito';
import {S3Client,GetObjectCommand,PutObjectCommand} from '@aws-sdk/client-s3';
import {readFile} from 'node:fs/promises';import path from 'node:path';
import {handleState,initialDocument} from './core';
const client=new S3Client({});const Bucket=process.env.DATA_BUCKET;const Key='company/state.json';
const store={async read(){try{const r=await client.send(new GetObjectCommand({Bucket,Key}));return {document:JSON.parse(await r.Body!.transformToString()),etag:r.ETag}}catch(e:any){if(e.name==='NoSuchKey'||e.$metadata?.httpStatusCode===404)return {document:initialDocument()};throw e}},async write(document:any,etag?:string){await client.send(new PutObjectCommand({Bucket,Key,Body:JSON.stringify(document),ContentType:'application/json',...(etag?{IfMatch:etag}:{IfNoneMatch:'*'})}))}};
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=31536000','X-Frame-Options':'DENY','Cache-Control':'no-store'};
export async function handler(event:any){
 const rawPath=event.rawPath||'/';
 if(rawPath.startsWith('/api/')){const res=rawPath==='/api/state'?await handleState(event,store,cognito):{statusCode:404,headers:{},body:'Not found'};return {...res,headers:{...headers,...res.headers}}}
 if(event.requestContext.http.method!=='GET')return {statusCode:405,headers,body:'Method not allowed'};
 if(rawPath==='/config.json')return {statusCode:200,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({clientId:process.env.CLIENT_ID,domain:process.env.AUTH_DOMAIN,region:process.env.AWS_REGION,directoryAccessVersion:1})};
 const file=rawPath==='/'?'index.html':rawPath.slice(1);
 if(!/^(index\.html|favicon\.ico|assets\/[\w.\-]+)$/.test(file))return {statusCode:404,headers,body:'Not found'};
 try{const bytes=await readFile(path.join(process.cwd(),'public',file));const ext=path.extname(file);return {statusCode:200,headers:{...headers,'Content-Type':({'.ico':'image/x-icon','.ttf':'font/ttf','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'} as any)[ext]||'application/octet-stream','Content-Security-Policy':`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' ${process.env.AUTH_DOMAIN} https://cognito-idp.${process.env.AWS_REGION}.amazonaws.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; object-src 'none'`},isBase64Encoded:true,body:bytes.toString('base64')}}catch{return {statusCode:404,headers,body:'Not found'}}
}

