import React from 'react';
import {createRoot} from 'react-dom/client';
import Dashboard from '../../src/dashboard';
import {setLanguage,t} from '../../src/i18n';
import '../../src/style.css';
import '../../src/brand.css';
import '../../src/workflow-requests.css';
import '../../src/inventory-workspace.css';

const pause=()=>new Promise(resolve=>setTimeout(resolve,30));
async function until<T>(find:()=>T, step=find.toString()){
  for(let tries=0;tries<90;tries++){const found=find();if(found)return found;await pause();}
  throw Error('Waiting for '+step+' on '+document.querySelector('h1')?.textContent+'; '+(one('[role="alert"]')?.textContent||''));
}
const one=(css:string)=>document.querySelector<HTMLElement>(css);
async function click(label:string,selector='button'){
  const button=await until(()=>Array.from(document.querySelectorAll<HTMLButtonElement>(selector)).find(b=>!b.disabled&&b.textContent?.trim()===t(label)),label);
  button.click();await pause();
}
async function change(selector:string,value:string){
  const field=await until(()=>document.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>(selector),selector);
  const prototype=field instanceof HTMLSelectElement?HTMLSelectElement.prototype:field instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype,'value')!.set!.call(field,value);
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement?'change':'input',{bubbles:true}));await pause();
}
async function navigate(label:string,mobile:boolean){
  if(mobile){one('.mobiletoggle')!.click();await pause();}
  const item=await until(()=>Array.from(document.querySelectorAll<HTMLButtonElement>('.sidebar nav button')).find(b=>b.childNodes.length&&b.textContent?.replace(/\d+$/, '').trim()===t(label)),label);item.click();await pause();
  if(one('aside.sidebar.open'))throw Error('Navigation stayed open.');
}
async function exercise(){
  const mobile=location.search.includes('mobile');
  setLanguage(mobile?'ar':'en');
  createRoot(document.getElementById('root')!).render(<Dashboard/>);
  await click('Explore demo');
  const cards=Array.from(document.querySelectorAll('.operations-kpi'));
  if(cards.length!==5||getComputedStyle(one('.sidebar')!).backgroundColor!=='rgb(255, 255, 255)')throw Error('The inventory overview did not use the approved dashboard.');
  if(mobile){
    const width=Number(new URLSearchParams(location.search).get('width'));
    if(width&&innerWidth!==width)throw Error('Unexpected mobile viewport '+innerWidth);
    if(getComputedStyle(one('.mobile-bottom-nav')!).display==='none')throw Error('Mobile shortcuts are missing');
    await change('.demo select','Operations1');
    await navigate('Device register',true);
    const row=await until(()=>one('.mobile-records tr.approval-row'));
    if(row.getBoundingClientRect().width>innerWidth||getComputedStyle(row).display!=='grid')throw Error('Inventory card overflows the viewport.');
    if(document.documentElement.scrollWidth>innerWidth+1)throw Error('The device register overflows at '+innerWidth);
    await navigate('Maintenance',true);
    await click('Update service','.service-mobile-action');
    await change('.service-editor textarea','Tested and replaced connector');
    await change('.service-editor select:has(option[value="working"])','working');
    await change('.service-editor input[type="number"]','0');
    await change('.service-editor input[maxlength="1500"]','SVC-123');
    await click('Save record','.service-editor button');
    await until(()=>!one('.service-editor'));
    const history=Array.from(document.querySelectorAll<HTMLButtonElement>('.service-register button')).find(b=>b.textContent?.includes(t('Repair returns')))!;
    history.click();await until(()=>one('.receipt-summary')?.textContent?.includes('Tested and replaced connector'));
    await navigate('Device register',true);
    await click('Request allocation','.headingactions button');
    await until(()=>one('dialog[open] select'));
  }else{
    await navigate('Device register',false);await click('Receive devices','.headingactions button');
    await click('Bulk intake');
    async function upload(body:string){
      const dt=new DataTransfer();dt.items.add(new File([body],'bank.csv',{type:'text/csv'}));
      const file=document.querySelector<HTMLInputElement>('input[type=file]')!;
      file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}));await pause();
    }
    await upload('TID,Serial,Model\n001,A1,N910\n001,A2,\n003,A3,N950');
    await until(()=>one('.modal [role=alert]')?.textContent?.includes('Duplicate in this file.'));
    if(!one('.import-preview')?.textContent?.includes('A3'))throw Error('Good row missing from preview.');
    await upload('TID,Serial,Model\n001,A1,N910\n002,A2,N950');
    for(const sn of ['A1','A2']){
      await change('.modal input[autocomplete=off]',sn);
      one('.modal input[autocomplete=off]')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await pause();
    }
    await change('select[aria-label="Screen A2"]','Broken');
    await click('Apply to demo','.modal button');
    await until(()=>one('.toast')?.textContent?.includes('Finance officer 2'));
    await click('Open request','.toast button');
    await until(()=>one('.request-details')?.textContent?.includes('Broken'));
    await change('.demo select','Owner');
    (one('.header-dropdown-trigger[aria-label="Account menu"]')!).click();await pause();
    await click('Settings','.account-shortcuts button');
    await until(()=>one('.role-slots'));
    await click('Remove user','.role-slots button');
    await change('.role-slots [role=alert] input','DEMO-1');
    await click('Confirm removal','.role-slots button');
    await until(()=>one('.role-slots')?.textContent?.includes('Vacant role'));
  }
}
function finish(check:string,message=''){
 document.body.dataset.check=check;document.body.dataset.message=message;
 if(parent!==window)parent.postMessage({check,message},location.origin);
}
exercise().then(()=>finish('passed')).catch(error=>finish('failed',String(error)));
