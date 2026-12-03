import React from 'react';
import {createRoot} from 'react-dom/client';
import {signInToFixture} from './workspace-account';
import Dashboard from '../../src/dashboard';
import Scanner from '../../src/scanner';
import {createDemoWorkspace} from '../../src/demo-workspace';
import {setLanguage,t} from '../../src/i18n';
import '../../src/style.css';
import '../../src/workflow-requests.css';
import '../../src/inventory-workspace.css';
import '../../src/brand.css';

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
async function clickAtCenter(element:HTMLElement){
  element.scrollIntoView({block:'center'});
  const rect=element.getBoundingClientRect();
  const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
  if(!hit||!element.contains(hit))throw Error('Control covered: '+element.textContent+' / '+element.className+' by '+hit?.tagName);
  element.click();await pause();
}
async function checkNavigation(mobile:boolean){
  const side=one('.sidebar')!;
  if(mobile){
    for(const selector of ['.mobiletoggle','.mobile-bottom-nav button:last-child']){
      const opener=one(selector)!;
      await clickAtCenter(opener);
      await until(()=>side.classList.contains('open'));
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
      await until(()=>getComputedStyle(side).visibility==='hidden'&&document.activeElement===opener,'close and restore focus');
    }
    await clickAtCenter(one('.mobiletoggle')!);
    const scrim=await until(()=>one('.operations-scrim'));
    const edge=document.dir==='rtl'?4:innerWidth-4;
    if(document.elementFromPoint(edge,120)!==scrim)throw Error('Drawer backdrop cannot be clicked');
    scrim.click();await until(()=>getComputedStyle(side).visibility==='hidden');
  }else if(getComputedStyle(one('.mobiletoggle')!).display!=='none'||getComputedStyle(side).visibility==='hidden'){
    throw Error('Desktop navigation should be pinned');
  }
  const bell=one('.header-dropdown-trigger')!;
  await clickAtCenter(bell);await until(()=>one('.header-dropdown-panel'));await clickAtCenter(bell);
  for(const page of ['Device register','Maintenance']){
    await navigate(page,mobile);
    await clickAtCenter(one('.notice.demo > button')!);
    await until(()=>one('.signed-in-user')?.textContent?.includes('QA-STAFF'),'company account restored');
    await until(()=>!one('.notice.demo')&&!!one('.headingactions button:not([disabled])')&&location.hash==='#/overview','exit to the company overview');
    await click('Explore demo');
  }
}
async function checkActivity(expected:number){
  await navigate('Reports',false);
  const scope='.activity-analysis';
  const open=()=>Array.from(document.querySelectorAll<HTMLButtonElement>(scope+' button')).find(b=>b.textContent?.includes(t('Open confirmed movements')))!;
  await change(scope+' .toolbar select:has(option[value="Al Rajhi"])','Al Rajhi');
  if(!open().disabled)throw Error('Bank with no movements should have zero results');
  await change(scope+' .toolbar select:has(option[value="Al Rajhi"])','SNB');
  await change(scope+' select:has(option[value="custom"])','custom');
  await change(scope+' input[type="datetime-local"]:first-of-type','2010-01-01T00:00');
  await change(scope+' label:last-of-type input[type="datetime-local"]','2099-01-01T00:00');
  if(!open().textContent?.includes('('+expected+')'))throw Error('Wrong confirmed total '+open().textContent);
  open().click();await until(()=>one('.movement-workspace'));
  if(document.querySelectorAll('.movement-workspace .event').length!==expected)throw Error('Movement rows differ from report total');
  if(document.querySelector<HTMLSelectElement>('.movement-workspace select:has(option[value="SNB"])')?.value!=='SNB')throw Error('Report drill-down lost the bank filter');
  await click('Export log','.movement-workspace button');
  await until(()=>one('.toast')?.textContent?.includes('('+expected+')'),'export filtered movements');
}
async function exercise(){
  if(location.search==='?scanner'){
    setLanguage('ar');
    const state=createDemoWorkspace(),serial=state.devices[0].serial;
    createRoot(document.getElementById('root')!).render(<Scanner mode="assign" state={state} busy={false} submit={()=>true}/>);
    for(const [value,count,message] of [[serial,1,'Serial found in inventory'],[serial.toLowerCase(),1,'Already scanned in this batch'],['QA-UNKNOWN',2,'Unknown serial']] as const){
      await change('.scan-tags input',value);
      one('.scan-tags input')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
      await until(()=>one('.scanner-section p[role=status]')?.textContent===count+' '+t('devices scanned')+' · '+value+' · '+t(message),message);
      if(document.activeElement!==one('.scan-tags input'))throw Error('Scan input lost focus');
    }
    return;
  }
  const width=Number(new URLSearchParams(location.search).get('width'));
  const mobile=!!width&&width<=800;
  setLanguage(width?'ar':'en');
  const direct=location.search.includes('link'),restricted=location.search.includes('restricted');
  await signInToFixture(restricted);
  if(direct)history.replaceState(null,'',location.search+'#/approvals/REQ1');
  createRoot(document.getElementById('root')!).render(<Dashboard/>);
  if(direct){
    if(restricted){
      await until(()=>one('[role=alert]')?.textContent===t('This page is disabled for your account'));
      if(one('.request-details'))throw Error('Restricted account opened a request');
      return;
    }
    await until(()=>one('.request-details')?.textContent?.includes('QA-COMPANY-SERIAL'));
    await click('Back to requests','.request-details button');
    await change('select[aria-label="Request status"]','approved');
    await change('input[aria-label="Search request code or requester"]','REQ1');
    const link=await until(()=>one('.approval-row a'));
    if(link.getAttribute('href')!=='/#/approvals/REQ1')throw Error('Wrong request link');
    link.click();await until(()=>one('.request-details'));
    await click('Back to requests','.request-details button');
    await until(()=>one('.approval-row a'));
    if(document.querySelector<HTMLInputElement>('input[aria-label="Search request code or requester"]')?.value!=='REQ1')throw Error('Lost request filters');
    return;
  }
  await click('Explore demo');
  const cards=Array.from(document.querySelectorAll('.operations-kpi'));
  if(cards.length!==5||getComputedStyle(one('.sidebar')!).backgroundColor!=='rgb(255, 255, 255)')throw Error('The inventory overview did not use the approved dashboard.');
  if(!width){
    const recent=await until(()=>one('.overview-register .textbutton'));
    const tid=recent.textContent!.trim();
    recent.click();await until(()=>one('.drawer h2')?.textContent===tid,'open the selected device');
    await clickAtCenter(one('.drawer .modalhead button')!);
    await change('.overview-search input',tid);
    await clickAtCenter(one('.overview-search button')!);
    await until(()=>one('.inventory-register .textbutton')?.textContent?.includes(tid),'search from the page header');
    await navigate('Overview',false);
    const role=await until(()=>Array.from(document.querySelectorAll<HTMLButtonElement>('.demo-role-switch button')).find(b=>b.textContent===t('Operations officer 1')));
    await clickAtCenter(role);await until(()=>role.getAttribute('aria-pressed')==='true');
    await change('.demo select','FinanceLead');
  }
  if(width)await checkNavigation(mobile);
  if(width&&!mobile)return;
  if(mobile){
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
    one('dialog button[type=submit]')!.click();
    await until(()=>one('dialog .field-error')?.textContent===t('Missing required field'),'Arabic required bank message');
    if(!document.activeElement?.matches('dialog select[aria-invalid=true]'))throw Error('Required bank did not receive focus');
  }else{
    await checkActivity(20);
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
    await change('.demo select','FinanceOfficer');
    await navigate('Approvals',false);
    const submitted=await until(()=>one('.approval-row.pending .textbutton'));
    submitted.click();await pause();
    await click('Approve bank batch','.request-details button');
    await checkActivity(22);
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
