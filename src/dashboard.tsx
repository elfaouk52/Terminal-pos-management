import {workspaceHash,pageForURL,approvalReference,approvalHash} from './workspace-routes';
import {ServiceDate,ServiceDisposition,ConditionDifference} from './service-visit-fields';
import {deviceModels} from './engine';
import {IdentityAudit,IdentityReview} from './identity-review';
import {isIncident,type IncidentEvidence} from './device-incidents';
import {IncidentFields,IncidentSummary} from './incident-fields';
import {ActorLabel} from './actor-display';
import {currentCondition,serviceOrigin} from './engine';
import {setLanguage,t,translateMessage,workspaceLocale} from './i18n';
'use client';
import {WorkspaceSession} from './workspace-session';
import Scanner,{scanMovementActions} from './scanner';
import Maintenance from './maintenance';
import {canOpenPage,permitted,staffTitles,workspacePages,type StaffRole} from './account-permissions';
import AccountShortcuts from './account-shortcuts';
import AccountSettings from './account-settings';
import {noActionDateFilter,type ActionDateFilter} from './last-action-filter';
import {actionDateRange} from './last-action-date';
import {eligibleDeviceMovement,filterInventory,inventoryIndex,stockSummary,type InventoryFilter} from './inventory-model';
import WorkspaceHome,{type StockFocus} from './workspace-home';
import WorkspaceShell from './workspace-shell';
import InventoryRegister,{inventoryPageSize} from './inventory-register';
import InventoryAnalytics,{type ActivityFocus} from './inventory-analytics';
import MovementRegister from './movement-register';
import {actionableRequests,createdReviewIds} from './review-queue';
import RepresentativeImport from './representative-import';
import ReviewNotification,{ReviewEmail} from './review-notification';
import {requestStatus} from './requests';
import WorkflowRequests,{AllocationRequestDialog,Notifications,RejectedBankIntakes} from './workflow-requests';
import {directServiceMovement,isFinance,mayPrepareAllocation,movementAllowed,visibleNotices,requestCode} from './workflow-rules';
import {reconcile} from './serial-reconciliation';
import FieldFeedback from './field-feedback';
import {sampleAccounts} from './demo-accounts';
import {requestProgress} from './workflow-requests';
import {movementActionTitle} from './inventory-controls';
import {ReceiptSummary,ServiceFields,receiptValues,type ReceiptDraft} from './service-fields';
import BulkImport from './bulk-import';
import {parseText,normalizeRows,validateRows} from './import';
import {apiFetch,signOut} from './auth';
import React,{useEffect,useMemo,useState,useRef} from 'react';
import {ArrowLeftRight,ArrowUpRight,Building2,CheckCircle2,History,Package,Plus,Printer,RefreshCw,ShieldCheck,TabletSmartphone,Users,X} from 'lucide-react';
import {State,Device,Condition,Event,Identity,emptyState,labels,actions,applyCommand} from './engine';
const defaultCondition:Condition={charger:true,screen:'Good',damage:''};
const fmt=(d:string)=>new Date(d).toLocaleString(workspaceLocale(),{timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'});
function applyDemoSeed(s:State,c:any,_actor:string){const maker:Identity={id:'demo-maker',name:'Demo device manager',role:'DeviceManagers'};const next=applyCommand(s,c,maker.name,maker);return c.type==='settings'?next:applyCommand(next,{type:'approve',requestId:next.requests![0].id},'Demo operations manager',{id:'demo-checker',name:'Demo operations manager',role:'OperationsManagers'})}
function demoState(){let s=emptyState();s=applyDemoSeed(s,{type:'settings',kind:'reps',name:'Demo · Riyadh representative',region:'Central',code:'R001',phone:'0500000001',city:'Riyadh'},'Demo');s=applyDemoSeed(s,{type:'settings',kind:'reps',name:'Demo · Jeddah representative',region:'Western',code:'R002',phone:'0500000002',city:'Jeddah'},'Demo');s=applyDemoSeed(s,{type:'intake',bank:'SNB',warehouse:'Main warehouse',condition:defaultCondition,note:'Sample bank delivery',rows:Array.from({length:12},(_,i)=>({tid:'DEMO-'+(10001+i),serial:(i%3!==2?'NL950-':'NL910-')+(82001+i),model:i%3!==2?'Newland N950':'Newland N910'}))},'Demo');s=applyDemoSeed(s,{type:'action',ids:s.devices.slice(0,6).map(d=>d.id),action:'assign',rep:s.reps[0].id,condition:defaultCondition,note:'Sample custody receipt'},'Demo');s=applyDemoSeed(s,{type:'action',ids:[s.devices[6].id,s.devices[7].id],action:'maintenance',condition:{charger:false,screen:'Broken',damage:'Screen replacement required'},dueDate:new Date(Date.now()-86400000).toISOString().slice(0,10),note:'Sample service request'},'Demo');return s}
function download(name:string,rows:any[][]){const q=(v:any)=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';const u=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();URL.revokeObjectURL(u)}
export default function Dashboard(){
 const session=useRef(new WorkspaceSession());
 const [data,setData]=useState<State>(emptyState()),[revision,setRevision]=useState(0),[demo,setDemo]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[toast,setToast]=useState(''),[requestedPage,setRequestedPage]=useState(()=>typeof window==='undefined'?'Overview':pageForURL(new URL(window.location.href))),[selected,setSelected]=useState<string[]>([]),[modal,setModal]=useState(''),[detail,setDetail]=useState<string|null>(()=>typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('device')),[mobile,setMobile]=useState(false);
 const [slow,setSlow]=useState(false);
 useEffect(()=>{if(!loading){setSlow(false);return;}const timer=setTimeout(()=>setSlow(true),5000);return()=>clearTimeout(timer);},[loading]);
 function setPage(next:string,hash=workspaceHash(next),replace=false){
  const url=new URL(window.location.href);
  if(url.hash!==hash){
   url.hash=hash;url.searchParams.delete('view');url.searchParams.delete('device');
   const fromList=next==='Approvals'&&!!approvalReference(hash)&&window.location.hash===workspaceHash('Approvals');
   if(replace)history.replaceState(null,'',url);else history.pushState({fromApprovalList:fromList},'',url);
  }
  setRequestedPage(next);
 }
 useEffect(()=>{
  const back=()=>{
   const url=new URL(window.location.href);
   if(demo&&approvalReference(url.hash)){setDemo(false);void refresh();}
   setRequestedPage(pageForURL(url));setDetail(url.searchParams.get('device'));
   setMobile(false);setModal('');setPreparing('');setOpenRequest(approvalReference(url.hash));setSelected([]);
  };
  window.addEventListener('popstate',back);window.addEventListener('hashchange',back);
  return()=>{window.removeEventListener('popstate',back);window.removeEventListener('hashchange',back);};
 },[demo]);
 const [identity,setIdentity]=useState<(Identity&{isOwner?:boolean;preferredLanguage?:'ar'|'en'})|null>(null);
 const [demoRole,setDemoRole]=useState<StaffRole|'Owner'>('FinanceLead');
 const [demoAccounts,setDemoAccounts]=useState(sampleAccounts);
 const training=demoAccounts.find(user=>user.role===demoRole);
 const [openRequest,setOpenRequest]=useState(()=>typeof window==='undefined'?'':approvalReference(window.location.hash));
 const [preparing,setPreparing]=useState('');
 const [unread,setUnread]=useState(0);
 const [seenLegacy,setSeenLegacy]=useState<string[]>([]);
 const previousWorkspacePage=useRef('Overview');
 const [filters,setFilters]=useState<InventoryFilter>({});
 const [preferredAction,setPreferredAction]=useState('');
 const [activity,setActivity]=useState<ActivityFocus>({});
 const [movementRoute,setMovementRoute]=useState(0);
 const [requestKindFilter,setRequestKindFilter]=useState('all');
 const [requestFilter,setRequestFilter]=useState('pending'),[editRep,setEditRep]=useState('');
 const actingIdentity=demo?(demoRole==='Owner'?{id:'demo-Owner',role:'Owner' as const,isOwner:true,name:'Demo user',code:'DEMO-ADMIN',email:'admin@example.test'}:
   training?{id:training.sub,name:training.name,staffRole:demoRole,email:training.email,code:training.code,role:demoRole==='FinanceLead'||demoRole==='FinanceOfficer'?demoRole:'OperationsManagers' as const,canEdit:true,permissions:training.permissions,allowedPages:training.allowedPages}:null):identity;
 const canView=(destination:string)=>canOpenPage(actingIdentity,destination);
 const page=canView(requestedPage)?requestedPage:requestedPage==='Terminals'&&canView('Assign')?'Assign':workspacePages.find(canView)??'Settings';
 const canRequestAllocation=permitted(actingIdentity,'request')&&data.roleWorkflow&&actingIdentity?.role==='OperationsManagers';
 const canIntake=canView('Terminals')&&movementAllowed(data,actingIdentity,'intake');
 const canMaintain=movementAllowed(data,actingIdentity,'repair');
 const canManageSettings=actingIdentity?.role==='Owner';
 const canManageReps=canManageSettings||(permitted(actingIdentity,'representatives')&&data.roleWorkflow&&actingIdentity?.role==='OperationsManagers');
 const scanActions=scanMovementActions
  .filter(action=>(action!=='repairFailed'||page!=='Assign')&&movementAllowed(data,actingIdentity,action));
 const allocation=data.requests?.find(request=>request.id===preparing);
 const [code,setCode]=useState(''),[phone,setPhone]=useState(''),[city,setCity]=useState('');
 const [bankReference,setBankReference]=useState(''),[receivedOn,setReceivedOn]=useState('');
 const [evidence,setEvidence]=useState<IncidentEvidence>({});
 const [disposition,setDisposition]=useState('');
 const [serviceDue,setServiceDue]=useState('');
 const [scans,setScans]=useState<string[]>([]);
 const [readingImport,setReadingImport]=useState(false);
 const [confirmMovement,setConfirmMovement]=useState(false);
 const [repairDrafts,setRepairDrafts]=useState<Record<string,ReceiptDraft>>({});
 const [repairConditions,setRepairConditions]=useState<Record<string,Condition>>({});
 const [bulkScreens,setBulkScreens]=useState<Record<string,string>>({});
 const [bulkChargers,setBulkChargers]=useState<Record<string,boolean>>({});
 const chargerFor=(serial:string)=>Object.hasOwn(bulkChargers,serial)?bulkChargers[serial]:cond.charger;
 const [rows,setRows]=useState(''),[tid,setTid]=useState(''),[serial,setSerial]=useState(''),[model,setModel]=useState('Newland N950'),[bank,setBank]=useState('SNB'),[warehouse,setWarehouse]=useState('Main warehouse'),[rep,setRep]=useState(''),[cond,setCond]=useState<Condition>(defaultCondition),[note,setNote]=useState(''),[action,setAction]=useState('assign'),[bulk,setBulk]=useState(false),[kind,setKind]=useState('reps'),[name,setName]=useState(''),[region,setRegion]=useState('Central');
 async function refresh(){session.current.invalidate();setLoading(true);setIdentity(null);setData(emptyState());try{await session.current.run(async()=>{const r=await apiFetch('/api/state');const v:any=await r.json();if(!r.ok)throw Error(v.error);return v},v=>{setData(v.state);setRevision(v.revision);setIdentity(v.identity);setError('')})}catch(e:any){setError(e.message)}finally{setLoading(false)}}
 useEffect(()=>{refresh()},[]);
 useEffect(()=>{if(identity?.preferredLanguage)setLanguage(identity.preferredLanguage)},[identity?.id,identity?.preferredLanguage]);
 useEffect(()=>{
  const url=new URL(window.location.href);
  if(requestedPage==='Settings')url.searchParams.set('view','settings');
  else if(url.searchParams.get('view')==='settings')url.searchParams.delete('view');
  if(url.href!==window.location.href)window.history.replaceState(null,'',url);
 },[requestedPage]);useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),8000);return()=>clearTimeout(t)}},[toast]);
 useEffect(()=>{
  if(demo||!data.roleWorkflow||!identity?.role)return;
  let active=true;
  async function poll(){
   try{
    const response=await apiFetch('/api/state?view=notifications');
    if(response.ok){const value=await response.json();if(active)setUnread(value.unread);}
   }catch{}
  }
  void poll();
  const timer=setInterval(poll,15000);
  return ()=>{active=false;clearInterval(timer);};
 },[demo,data.roleWorkflow,identity?.id,identity?.role,revision]);
 async function refreshWorkflow(){
  if(busy||loading||demo)return;
  session.current.invalidate();
  try{
   await session.current.run(async()=>{
    const response=await apiFetch('/api/state');
    if(!response.ok)throw Error('Unable to load workspace');
    return response.json();
   },value=>{if(value.revision>=revision){setData(value.state);setRevision(value.revision);setIdentity(value.identity);setError('');}});
  }catch(error){setError(error.message);}
 }
 function exportCSV(name:string,rows:any[][]){
  download(name,rows);setSavedRequest('');setToast(t('Download started')+' · '+name+' ('+Math.max(0,rows.length-1)+')');
 }
 const saveError=useRef('');
 const [savedRequest,setSavedRequest]=useState('');
 async function saveForScanner(command:any){return await save(command)?true:{error:saveError.current}}
 async function save(command:any){
  saveError.current='';
  if(!demo&&(loading||!identity)){saveError.current='Load the authenticated workspace before making changes.';setError(saveError.current);return false;}
  session.current.invalidate();setBusy(true);setError('');
  try{
   let next:State;
   if(demo)next=applyCommand(data,command,actingIdentity!.name,actingIdentity!);
   else{
    const r=await apiFetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,command})});
    const v=await r.json();if(!r.ok)throw Error(v.error);
    next=v.state;setRevision(v.revision);setIdentity(v.identity);
    if(!next.roleWorkflow){const ids=createdReviewIds(command.type,data,next,v.identity.id);if(ids.length)setNotificationIds(ids);}
   }
   setData(next);
   if(next.roleWorkflow)setUnread(visibleNotices(next,actingIdentity!).filter(n=>!n.readBy?.includes(actingIdentity!.id)).length);
   if(command.type==='readNotice')return true;
   const changedId=command.requestId||command.selections?.[0]?.requestId||next.requests?.find(r=>!index.requests.has(r.id))?.id;
   const changed=next.requests?.find(r=>r.id===changedId);
   if(command.type==='requestAllocation'&&changed&&canView('Approvals')){setQueueOnly(false);selectRequest(changed.id,changed.code||changed.id);}
   setSavedRequest(changed?.id||'');
   setModal('');setSelected([]);
   setToast(changed?requestCode(changed)+' · '+requestProgress(changed,next):t(demo?'Demo updated — no company records changed':'Saved to your workspace'));
   return true;
  }catch(e:any){saveError.current=e.message;setError(e.message);return false;}finally{setBusy(false);}
 }
 const [queueOnly,setQueueOnly]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('view')==='approvals');
 const [notificationIds,setNotificationIds]=useState<string[]>([]);
 async function sendReviewEmail(requestIds:string[]):Promise<ReviewEmail>{
  const r=await apiFetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,command:{type:'notifyReviewers',requestIds}})});
  const response=await r.json();if(!r.ok)throw Error(response.error||'Email delivery could not be confirmed.');
  setData(response.state);setRevision(response.revision);setIdentity(response.identity);
  return response.reviewEmail||{status:'unknown'};
 }
 const [tablePage,setTablePage]=useState(0);
 const [actionDates,setActionDates]=useState(noActionDateFilter);
 const index=useMemo(()=>inventoryIndex(data),[data]);
 const stock=useMemo(()=>stockSummary(index.tracked,index),[index]);
 const dateRange=actionDateRange(actionDates.period,actionDates.from,actionDates.to,Date.now());
 const validDates=actionDates.period!=='custom'||!!dateRange;
 const isInventoryPage=['Terminals','Assign','Trash'].includes(page);
 const filtered=useMemo(()=>!isInventoryPage||!validDates?[]:filterInventory(data.devices,index,{
  ...filters,archived:page==='Trash',date:dateRange,
 }),[data.devices,index,page,isInventoryPage,validDates,filters,dateRange?.from,dateRange?.to]);
 const selectedIds=new Set(selected);
 const matchingSelection=filtered.filter(device=>selectedIds.has(device.id)).map(device=>device.id);
 const location=(d:Device)=>d.status==='assigned'?t(index.reps.get(d.rep)?.name||'—'):d.status==='warehouse'?t(d.warehouse||'Not recorded'):d.status==='maintenance'?([t('Service center'),index.reps.get(serviceOrigin(data,d).rep)?.name].filter(Boolean).map(t).join(' · ')):d.status==='terminated'?t('Returned to bank'):t(labels[d.status]||'Unclassified status');
 const confirmed=index.devices.get(detail);
 const current=confirmed||index.latestRequest.get(detail)?.changes.find(change=>change.after.id===detail)?.after;
 useEffect(()=>{
  if(!demo&&!identity)return;
  if(!demo&&detail&&new URLSearchParams(window.location.search).has('device')&&!canView('Terminals')){setDetail(null);}
  const url=new URL(window.location.href);
  if(detail&&current&&canView('Terminals')&&!demo)url.searchParams.set('device',detail);else url.searchParams.delete('device');
  if(url.href!==window.location.href)history.replaceState(history.state,'',url);
 },[detail,current?.id,demo,identity?.id]);
 const latestApproval=index.latestApproval;
 const trackedRequest=current&&index.latestRequest.get(current.id);
 function clearSelection(){
  setSelected([]);
  setTablePage(0);
 }
 function clearInventory(){
  clearSelection();
  setFilters({});setPreferredAction('');setActionDates(noActionDateFilter);
 }
 function navigate(next:string){
  if(!canView(next)){setError('This page is disabled for your account');return false;}
  setError('');setDetail(null);
  if(next==='Settings'){
   if(page!=='Settings')previousWorkspacePage.current=page;
   setMobile(false);setPage(next);return true;
  }
  setPage(next);setQueueOnly(false);setRequestFilter('pending');setRequestKindFilter('all');setOpenRequest('');
  setPreparing('');setMobile(false);setDetail(null);clearInventory();
  if(next==='Movements'){setActivity({});setMovementRoute(value=>value+1);}
  return true;
 }
 function showInventory(focus:StockFocus,action=''){
  if(!navigate(canView('Terminals')?'Terminals':'Assign'))return;
  setFilters(focus);setPreferredAction(movementAllowed(data,actingIdentity,action)?action:'');
 }
 function selectRequest(id:string,reference?:string){
  if(!canView('Approvals')){setError('This page is disabled for your account');return;}
  if(!id&&!demo&&history.state?.fromApprovalList){history.back();return;}
  const key=reference||index.requests.get(id)?.code||id;
  setPage('Approvals',key&&!demo?approvalHash(key):workspaceHash('Approvals'),!key);
  setOpenRequest(key);
  setMobile(false);setDetail(null);setError('');
 }
 function showRequest(id:string){selectRequest(id);}
 function showRequests(mine:boolean,kind='all'){
  if(!navigate('Approvals'))return;
  setQueueOnly(mine);setRequestKindFilter(kind);
 }
 function showActivity(focus:ActivityFocus={}){
  if(!navigate('Movements'))return;
  setActivity(focus);
 }
 function receive(){
  if(!navigate('Terminals'))return;
  openIntake();
 }
 function toggleSelection(ids:string[],add:boolean){
  const changed=new Set(matchingSelection);
  for(const id of ids){if(add)changed.add(id);else changed.delete(id);}
  if(changed.size>inventoryPageSize){setError('Select up to 200 devices per batch');return;}
  setSelected([...changed]);
 }
 function openScanner(){
  setError('');setModal('scanAssign');
 }
 function intakePreference(){return 'arrab-intake-'+(demo?'training:':'live:')+actingIdentity?.id;}
 function openIntake(){if(!canIntake){setError('Your role cannot receive devices from the bank.');return;}let previous:{bank?:string;warehouse?:string}={};
 try{previous=JSON.parse(localStorage.getItem(intakePreference())||'{}')||{};}catch{}
 setBank(data.banks.includes(previous.bank)?previous.bank:data.banks[0]||'');setWarehouse(data.warehouses.includes(previous.warehouse)?previous.warehouse:data.warehouses[0]||'');
 setReceivedOn(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));setBankReference('');
 setTid('');setSerial('');setRows('');setScans([]);setBulkChargers({});setBulkScreens({});setNote('');setCond(defaultCondition);setBulk(false);setError('');setModal('intake')}
 function movementOptions(ids:string[]){
  const devices=ids.map(id=>index.devices.get(id));
  const mixedBanks=data.roleWorkflow&&new Set(devices.map(device=>device?.bank)).size>1;
  return ids.length?Object.entries(actions).filter(([key])=>movementAllowed(data,actingIdentity,key)
   &&(key!=='terminate'||!mixedBanks)&&!(data.roleWorkflow&&key==='archive'&&devices.some(d=>d?.status==='terminated'))
   &&devices.every(device=>device&&eligibleDeviceMovement(device,key))):[];
 }
 function openAction(ids:string[],act=''){
  setConfirmMovement(false);setEvidence({});setServiceDue('');setDisposition('');setRepairDrafts({});setRepairConditions({});
  const options=movementOptions(ids);
  if(!options.length){setError('Your role cannot submit this movement');return;}
  if(!options.some(([key])=>key===act))act='';if(ids.some(id=>index.pendingByDevice.has(id))){setError('A selected device already has a pending request.');return;}setSelected(ids);setAction(act);const d=data.devices.find(x=>x.id===ids[0]);setCond(currentCondition(d?.condition||defaultCondition));setSerial(d?.serial||'');setNote('');setRep('');setError('');setModal('action')}
 const myQueue=actionableRequests(data,actingIdentity);
 const pending=(data.requests||[]).filter(r=>r.status==='pending');
 const approvalView=(e:Event)=><div className={'approval '+requestStatus(data,e)}><b>{e.phase==='requested'?t('Request recorded — proposed change'):e.phase==='rejected'?t('Rejected — custody unchanged'):e.phase==='approved'?t('Approved — change applied'):e.repAfter?t('Representative profile updated'):t('Historical record')}</b><small>{t(requestStatus(data,e))}</small>{e.repAfter&&<p>{['name','code','phone','region','city'].map(k=><span key={k}>{t(k)}: {e.repBefore?.[k]||t('Not recorded')} → {e.repAfter?.[k]||t('Not recorded')}<br/></span>)}</p>}{e.requestId&&<button onClick={()=>{setDetail(null);setRequestFilter('all');navigate('Approvals')}}>{t("View requests")}</button>}</div>;
 const conditionFields=<fieldset><legend>{t("Condition at handover")}</legend><div className="formgrid"><label>{t("Charger")}<select value={cond.charger?'yes':'no'} onChange={e=>setCond({...cond,charger:e.target.value==='yes'})}><option value="yes">{t("Included")}</option><option value="no">{t("Missing")}</option></select></label><label>{t("Screen")}<select value={cond.screen} onChange={e=>setCond({...cond,screen:e.target.value})}>{['Good','Broken'].map(s=><option key={s} value={s}>{t(s)}</option>)}</select></label></div><label>{t("Other damage / inspection notes")}<input maxLength={1000} value={cond.damage} onChange={e=>setCond({...cond,damage:e.target.value})} placeholder={t("e.g. damaged charging port, casing scratches")}/></label></fieldset>;
 const whField=<label>{t("Receiving warehouse")}<select value={warehouse} onChange={e=>setWarehouse(e.target.value)}>{data.warehouses.map(w=><option key={w} value={w}>{t(w)}</option>)}</select></label>;
 let intakeMatched=false;
 if(bulk&&rows.trim())try{intakeMatched=reconcile(normalizeRows(parseText(rows)).map(row=>row.serial),scans).matched;}catch{}
 const selectedAction=page==='Trash'?'restore':preferredAction||'';
 return <><FieldFeedback/><WorkspaceShell page={page} mobile={mobile} toggleMenu={()=>setMobile(!mobile)} navigate={navigate} canView={canView}
  queue={myQueue.length} overdue={stock.overdue}
  onBack={page==='Settings'?()=>setPage(previousWorkspacePage.current):undefined}
  account={(demo||identity)&&<>
   {actingIdentity&&<div className="signed-in-user"><strong dir="auto"><ActorLabel record={{actor:actingIdentity.name,actorId:actingIdentity.id,staffRole:actingIdentity.staffRole,role:actingIdentity.role}}/></strong>{actingIdentity.code&&<small>{t('Account code')}: <bdi>{actingIdentity.code}</bdi></small>}</div>}
   {canView('Approvals')&&<Notifications state={data} identity={actingIdentity} busy={busy}
    unread={data.roleWorkflow?(demo?visibleNotices(data,actingIdentity).filter(notice=>!notice.readBy?.includes(actingIdentity?.id)).length:unread):
     myQueue.filter(request=>!seenLegacy.includes(request.id)).length}
    legacyRequests={data.roleWorkflow?undefined:myQueue} seenLegacy={seenLegacy} onOpen={refreshWorkflow}
    onRead={async (noticeId,requestId)=>{
     showRequest(requestId);
     if(!noticeId){setSeenLegacy(previous=>[...previous,requestId]);return;}
     if(!data.notices?.find(notice=>notice.id===noticeId)?.readBy?.includes(actingIdentity?.id))await save({type:'readNotice',noticeId});
    }}/>}
   <AccountShortcuts demo={demo} onSettings={()=>navigate('Settings')} onChange={refreshWorkflow}/>
  </>}
  actions={<>
   {page==='Overview'&&!demo&&<button disabled={busy||loading} onClick={()=>{
    session.current.invalidate();setData({...demoState(),roleWorkflow:true});setDemoAccounts(sampleAccounts());setDemoRole('FinanceLead');setSavedRequest('');setToast('');setDemo(true);setError('');setSelected([]);
   }}>{t('Explore demo')}</button>}
   {!loading&&!demo&&<button disabled={busy} onClick={refreshWorkflow}><RefreshCw size={16}/>{t('Refresh')}</button>}
   {page==='Settings'&&!demo&&<button onClick={signOut}>{t('Sign out')}</button>}
   {canIntake&&['Overview','Terminals'].includes(page)&&<button className="primary" onClick={receive}><Plus size={17}/>{t('Receive devices')}</button>}
   {['Assign','Terminals'].includes(page)&&canView('Assign')&&canRequestAllocation&&!preparing&&<button className="primary" aria-haspopup="dialog" onClick={()=>{setError('');setModal('requestAllocation');}}>
    <Plus size={17}/>{t('Request allocation')}</button>}
   {(canView('Assign')&&['Terminals','Assign'].includes(page)||actingIdentity?.role!=='OperationsManagers'&&page==='Maintenance')&&!preparing&&scanActions.length>0&&
    <button onClick={()=>openScanner()}>{t(isFinance(actingIdentity?.role)?'Allocate devices':'Assign devices')}</button>}
  </>}>
 {demo?<div className="notice demo"><b>{t("Demo workspace")}</b><select aria-label={t("Demo manager role")} value={demoRole} onChange={e=>{setDemoRole(e.target.value as StaffRole|'Owner');setModal('');setPreparing('');setDetail(null);clearSelection();setOpenRequest('');setSavedRequest('');setToast('');setError('');}}>{Object.entries({...staffTitles,Owner:'Super admin'}).filter(([role])=>role==='Owner'||demoAccounts.some(user=>user.role===role)).map(([value,title])=><option key={value} value={value}>{t(title)}</option>)}</select><span>{t("Sample records only. Changes here are not saved to your company inventory.")} {t("Choose a role to try a request. Use the return button to leave the demo.")}</span><button disabled={busy||loading} onClick={()=>{setDemo(false);setOpenRequest('');setModal('');setPreparing('');setSavedRequest('');setToast('');setDetail(null);clearInventory();setPage('Overview',workspaceHash('Overview'),true);void refresh()}}>{t("Return to live workspace")}</button></div>:null}
 {!demo&&identity&&requestedPage==='Approvals'&&!canView('Approvals')&&<p role="alert" className="error">{t('This page is disabled for your account')}</p>}
 {error&&!modal&&<div className="error" role="alert">{translateMessage(error)} <button disabled={busy||loading} onClick={()=>demo?setError(''):refresh()}>{t("Refresh")}</button>{error.includes('Sign in')&&<a href="/">{t("Sign in again")}</a>}</div>}{loading&&!demo&&<section className="workspace-loading" role="status" aria-busy="true"><p>{t(slow?'Loading is taking longer than usual.':'Loading your cloud workspace…')}</p><div aria-hidden="true"><i/><i/><i/><i/></div></section>}
 {(demo||identity)&&<>
 {page==='Overview'&&canManageSettings&&(!data.reps.length||!data.devices.length)&&<section className="panel"><div className="sectionhead"><h2>{t('Workspace setup')}</h2></div><div className="toolbar">{[['banks','Workspace settings'],['warehouses','Workspace settings'],['regions','Workspace settings'],['Representatives','Representatives'],['Terminals','Terminals']].map(([label,destination],i)=><button key={label} onClick={()=>navigate(destination)}>{[data.banks,data.warehouses,data.regions,data.reps,data.devices][i].length?'✓ ':''}{t(label)}</button>)}</div></section>}
 {page==='Overview'&&<WorkspaceHome state={data} index={index} stock={stock} queue={myQueue} pending={pending} canReceive={canIntake} canView={canView} canReturnBank={canView('Assign')&&movementAllowed(data,actingIdentity,'terminate')}
  location={location} receive={receive} assign={()=>navigate('Assign')} maintenance={()=>navigate('Maintenance')} reports={()=>navigate('Reports')}
  allRequests={showRequests} openRequest={showRequest} openDevice={setDetail} register={()=>showActivity()} inventory={showInventory}/>}
 {page==='Assign'&&allocation&&mayPrepareAllocation(allocation,actingIdentity)&&<section className="panel request-details">
  <div className="sectionhead"><h2>{t('Allocation scan')} <b dir="ltr">{requestCode(allocation)}</b></h2>
  <button onClick={()=>{setPage('Approvals');setOpenRequest(allocation.id);setPreparing('');}}>{t('Back to requests')}</button></div>
  <Scanner key={allocation.id} mode="assign" state={data} allocation={allocation} busy={busy} submit={async command=>{
   const result=await saveForScanner(command);
   if(result===true){setPreparing('');setOpenRequest(allocation.id);setPage('Approvals');}
   return result;
  }}/>
 </section>}
 {page==='Trash'&&<RejectedBankIntakes requests={data.requests||[]} open={showRequest}/>}
 {!preparing&&isInventoryPage&&<InventoryRegister emptyAction={page==='Terminals'&&canIntake?{label:'Receive devices',open:receive}:page!=='Trash'&&canRequestAllocation&&canView('Assign')?{label:'Request allocation',open:()=>{navigate('Assign');setModal('requestAllocation');}}:undefined} state={data} index={index} page={page} rows={filtered} filters={filters} range={dateRange} dates={actionDates} validDates={validDates}
  update={value=>{setFilters(value);clearSelection();}} onDates={value=>{setActionDates(value);clearSelection();}} clear={clearInventory}
  tablePage={tablePage} goToPage={setTablePage} chosen={matchingSelection} toggle={toggleSelection} unselect={()=>setSelected([])}
  canRestore={canManageSettings} actionLabel={selectedAction?actions[selectedAction]:'Record movement'}
  canMove={!busy&&(page==='Trash'?canManageSettings:canView('Assign'))&&movementOptions(matchingSelection).some(([key])=>!preferredAction||key===preferredAction)&&!matchingSelection.some(id=>index.pendingByDevice.has(id))}
  openAction={()=>openAction(matchingSelection,selectedAction)} openDevice={setDetail} openRequest={showRequest} location={location} download={exportCSV}/>}
 {page==='Maintenance'&&<Maintenance state={data} canEdit={canMaintain} busy={busy} submit={save} viewDevice={setDetail}/>}
 {modal==='scanAssign'&&<div className="overlay"><section className="modal" role="dialog" aria-modal="true" aria-label={t("Assign devices")}><div className="modalhead"><h2>{t("Assign devices")}</h2><button disabled={busy} onClick={()=>setModal('')}>{t("Close")}</button></div>{error&&<p role="alert">{translateMessage(error)}</p>}<Scanner mode="assign" state={data} busy={busy} submit={saveForScanner} allowedActions={scanActions} directMaintenance={canMaintain}/></section></div>}
 {page==='Assign'&&!data.roleWorkflow&&<div className="notice"><Package size={18}/><span>{t("Select devices in the table or use Assign devices to scan serials and assign from a warehouse, return custody to a warehouse, or send to / receive from maintenance. A device with a representative must return to a warehouse before assignment to another representative. Confirmed custody changes only after approval by a different finance or operations manager. Pending requests reserve the devices.")}</span></div>}
 {page==='Approvals'&&<section className="panel">
  {!openRequest&&<div className="sectionhead"><div><h2>{t('Manager approvals')}</h2>
    <p>{queueOnly?myQueue.length:pending.length} {t('pending requests · Confirmed inventory changes only after approval')}</p></div>
    {queueOnly&&<button onClick={()=>setQueueOnly(false)}>{t('Show all requests')}</button>}

  </div>}
  <WorkflowRequests state={data} requests={queueOnly?myQueue:data.requests||[]} filter={queueOnly?'pending':requestFilter}
   statusControl={<select disabled={queueOnly} aria-label={t('Request status')} value={requestFilter} onChange={e=>setRequestFilter(e.target.value)}>
      {['pending','approved','rejected','all'].map(value=><option key={value} value={value}>{t(value)}</option>)}</select>} key={requestKindFilter} initialKind={requestKindFilter} open={openRequest} select={selectRequest} linkable={!demo} clearFilters={()=>{setQueueOnly(false);setRequestFilter('all');setRequestKindFilter('all');}} identity={actingIdentity} busy={busy} location={location} save={save}
   viewDevice={setDetail} prepare={id=>{if(navigate('Assign'))setPreparing(id);}}/>
 </section>}
 {page==='Movements'&&<MovementRegister key={movementRoute} state={data} index={index} focus={activity} change={setActivity}
  location={location} openDevice={setDetail} openRequest={showRequest} exportCSV={exportCSV} approvalView={approvalView}/>}
 {page==='Representatives'&&<section className="panel"><div className="sectionhead"><div><h2>{t("Representatives & custody")}</h2><p>{t("Every representative belongs to a sales region")}</p></div><button disabled={!canManageReps} className="primary" onClick={()=>{setEditRep('');setKind('reps');setName('');setCode('');setPhone('');setCity('');setModal('settings')}}><Plus size={16}/> {t("Add representative")}</button></div>{canManageReps&&<RepresentativeImport state={data} busy={busy} submit={save}/>}<div className="repgrid">{data.reps.map(r=><div className="repcard" key={r.id}><div className="avatar pale">{r.name.charAt(0)}</div><h3>{t(r.name)}</h3><p>{t(r.region)} · {t(r.city||'City not recorded')}</p><p>{t("Code:")} {r.code||'Not recorded'}<br/>{t("Phone:")} {r.phone||'Not recorded'}</p><strong>{index.tracked.filter(d=>(d.status==='assigned'&&d.rep===r.id)||(d.status==='maintenance'&&serviceOrigin(data,d).rep===r.id)).length}</strong><small>{t("devices in custody")}</small><button disabled={!canManageReps} onClick={()=>{setEditRep(r.id);setKind('reps');setName(r.name);setCode(r.code||'');setPhone(r.phone||'');setCity(r.city||'');setRegion(r.region);setModal('settings')}}>{t("Edit representative")}</button><button onClick={()=>showInventory({status:'assigned',scope:{rep:r.id}})}>{t("View assigned devices")} <ArrowUpRight size={16}/></button></div>)}{!data.reps.length&&<div className="empty"><Users size={32}/><h3>{t("Add your sales team")}</h3><p>{t("Create representatives before assigning devices.")}</p></div>}</div></section>}
 {page==='Settings'&&<AccountSettings key={actingIdentity?.id} identity={actingIdentity} demo={demo} training={demoAccounts} setTraining={setDemoAccounts} onChange={refreshWorkflow}/>}
 {page==='Workspace settings'&&<>{canManageSettings&&<IdentityAudit state={data} open={setDetail}/>}<div className="notice"><ShieldCheck size={18}/><span>{t(data.roleWorkflow?'Each Finance officer needs the other officer’s approval. Operations verifies the allocated serials.':'Configure one Finance Lead, one Finance Officer and two Operations accounts first.')}</span></div><div className="settingsgrid">{['banks','warehouses','regions','models'].map(k=><section className="panel" key={k}><div className="sectionhead"><h2>{t(k)}</h2><button disabled={!canManageSettings} onClick={()=>{setEditRep('');setKind(k);setName('');setModal('settings')}}><Plus size={15}/> {t("Add")}</button></div><div className="settinglist">{(k==='models'?deviceModels(data):data[k as 'banks']).map(n=><div key={n}><Building2 size={17}/>{t(n)}<CheckCircle2 size={15}/></div>)}</div></section>)}</div></>}
 {page==='Reports'&&<InventoryAnalytics state={data} index={index} inventory={showInventory} activity={showActivity}/>}
 </>}
 {page!=='Settings'&&<footer><span>{t("ARRAB TERMINAL OPERATIONS")}</span><span><ShieldCheck size={13}/> {demo?t('Isolated demo session'):t('Cloud records · Private access')} {t("· Riyadh time")}</span></footer>}</WorkspaceShell>
 {notificationIds.length>0&&<ReviewNotification requestIds={notificationIds} send={sendReviewEmail} onClose={()=>setNotificationIds([])}/>}
 {toast&&<div className="toast" role="status"><CheckCircle2 size={19}/>{translateMessage(toast)}{savedRequest&&canView('Approvals')&&<button onClick={()=>{setToast('');showRequest(savedRequest);}}>{t('Open request')}</button>}</div>}
 {modal==='requestAllocation'&&['Assign','Terminals'].includes(page)&&canView('Assign')&&canRequestAllocation&&!preparing&&
  <AllocationRequestDialog state={data} busy={busy} save={save} error={error} onDismiss={()=>{setError('');setModal('');}}/>}
 {['intake','action','settings'].includes(modal)&&<div className="overlay" onClick={()=>!busy&&setModal('')}><section className="modal" role="dialog" aria-modal="true" aria-label={modal==='intake'?'Receive devices':modal==='action'?'Record movement':'Add '+kind} onClick={e=>e.stopPropagation()}><div className="modalhead"><div><p className="eyebrow">{modal==='intake'?t('BANK → WAREHOUSE'):t('ARRAB OPERATIONS')}</p><h2>{modal==='intake'?t('Receive devices'):modal==='action'?t('Record movement'):t(editRep?'Edit representative':({reps:'Add representative',regions:'Add region',banks:'Add bank',warehouses:'Add warehouse',models:'Add device model'} as Record<string,string>)[kind]||'Add representative')}</h2></div><button className="iconbtn" disabled={busy} onClick={()=>setModal('')} aria-label={t("Close dialog")}><X size={21}/></button></div><form onSubmit={async e=>{e.preventDefault();if(modal==='action'&&!confirmMovement){setConfirmMovement(true);return;}const another=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value==='another';if(modal==='settings')save({type:'settings',kind,name,region,code,phone,city,...(editRep?{editId:editRep}:{})});else if(modal==='intake'){if(bulk&&!intakeMatched){setError('Resolve unmatched serials before approving');return;}let parsed;try{parsed=bulk?validateRows(normalizeRows(parseText(rows)),data.devices,bank):[{tid,serial,model}]}catch(err:any){setError(err.message);return};const saved=await save({type:'intake',bankReference,receivedOn,rows:parsed,...(bulk?{scans}:{}),bank,warehouse,condition:cond,note,
  ...(data.roleWorkflow&&bulk?{conditions:Object.fromEntries(parsed.map(row=>[row.serial,{...cond,charger:chargerFor(row.serial),screen:bulkScreens[row.serial]||cond.screen}]))}:{})});if(saved){try{localStorage.setItem(intakePreference(),JSON.stringify({bank,warehouse}));}catch{}if(another)openIntake();}}else {let receipts;try{if(['repair','repairFailed'].includes(action))receipts=Object.fromEntries(selected.map(id=>[id,receiptValues(repairDrafts[id])]));}catch(err){setError((err as Error).message);return;}save({type:'action',...(receipts?{receipts,conditions:Object.fromEntries(selected.map(id=>[id,repairConditions[id]||currentCondition(index.devices.get(id)!.condition)]))}:{}),ids:selected,action,rep,warehouse,serial,condition:cond,note,evidence,disposition,...(action==='maintenance'?{conditions:Object.fromEntries(selected.map(id=>[id,repairConditions[id]||currentCondition(index.devices.get(id)!.condition)]))}:{}),...(action==='maintenance'&&serviceDue?{dueDate:serviceDue}:{})})}}}>
 {error&&<div className="error" role="alert">{translateMessage(error)}</div>}
 {modal==='action'&&confirmMovement?<section className="movement-review"><h3>{t('Review movement')}</h3><p>{t(actions[action])} · {selected.length} {t('Devices')}</p>
  {action==='assign'&&<p>{t('Receiving representative')} · {t(index.reps.get(rep)?.name||'')}</p>}{action==='warehouse'&&<p>{t('Receiving warehouse')} · {t(warehouse)}</p>}
  <ul>{selected.map(id=><li key={id}><bdi>{index.devices.get(id)?.serial}</bdi>{action==='repair'&&selected.length===1&&serial!==index.devices.get(id)?.serial&&<> → <bdi>{serial}</bdi></>}{repairDrafts[id]&&<span> · {repairDrafts[id].work} · {t(repairDrafts[id].operating==='working'?'Working':'Still faulty')} · {repairDrafts[id].cost||t('Not recorded')}</span>}</li>)}</ul>
  <IncidentSummary value={isIncident(action)?evidence:undefined}/><p>{note}</p><button type="button" onClick={()=>setConfirmMovement(false)}>{t('Edit details')}</button></section>:modal==='settings'?<><label>{t("Name")}<input required maxLength={150} value={name} onChange={e=>setName(e.target.value)}/></label>{kind==='reps'&&<><div className="formgrid"><label>{t("Representative code")}<input required maxLength={50} value={code} onChange={e=>setCode(e.target.value)}/></label><label>{t("Phone number")}<input required type="tel" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)}/></label></div><label>{t("City")}<input required maxLength={100} value={city} onChange={e=>setCity(e.target.value)}/></label><label>{t("Sales region")}<select value={region} onChange={e=>setRegion(e.target.value)}>{data.regions.map(r=><option key={r} value={r}>{t(r)}</option>)}</select></label></>}</>:<>{modal==='intake'?<><div className="tabs"><button type="button" className={!bulk?'selected':''} onClick={()=>{setBulk(false);setRows('');setScans([]);setBulkChargers({});setBulkScreens({});}}>{t("Single device")}</button><button type="button" className={bulk?'selected':''} onClick={()=>setBulk(true)}>{t("Bulk intake")}</button></div><div className="formgrid"><label>{t("Issuing bank")}<select value={bank} onChange={e=>setBank(e.target.value)}>{data.banks.map(b=><option key={b} value={b}>{t(b)}</option>)}</select></label>{whField}<label>{t('Bank receipt date')} *<input required type="date" value={receivedOn} onChange={e=>setReceivedOn(e.target.value)}/></label><label>{t('Bank document reference')}<input value={bankReference} maxLength={150} onChange={e=>setBankReference(e.target.value)}/></label></div>{bulk?<BulkImport scans={scans} setScans={setScans} onChange={value=>{setRows(value);setScans([]);setBulkChargers({});setBulkScreens({});}} devices={data.devices} bank={bank} onReading={setReadingImport}
 screen={data.roleWorkflow?{value:(serial)=>bulkScreens[serial]||cond.screen,update:(serial,screen)=>setBulkScreens(old=>({...old,[serial]:screen}))}:undefined}
 charger={data.roleWorkflow?{included:chargerFor,update:(serial,charger)=>setBulkChargers(old=>({...old,[serial]:charger}))}:undefined}/>:<><div className="formgrid"><label>{t("Terminal ID (TID)")}<input required value={tid} onChange={e=>setTid(e.target.value)} maxLength={150} placeholder={t("e.g. 12345678")}/></label><label>{t("Serial number")}<input required value={serial} onChange={e=>setSerial(e.target.value)} maxLength={150} placeholder={t("Manufacturer serial")}/></label></div><label>{t("Device model")}<input list="workspace-device-models" required value={model} onChange={e=>setModel(e.target.value)} maxLength={150}/><datalist id="workspace-device-models">{deviceModels(data).map(value=><option value={value} key={value}/>)}</datalist></label></>}</>:<><div className="infobox">{selected.length} {t("device")}{selected.length!==1?t('s'):''} {t("selected · TID remains unchanged")}</div><label>{t("Movement type")}<select required value={action} onChange={e=>setAction(e.target.value)}><option value="">{t('Select…')}</option>{movementOptions(selected).map(([k,v])=><option key={k} value={k}>{t(v)}</option>)}</select></label>{action==='assign'&&selected.some(id=>data.devices.find(d=>d.id===id)?.status!=='warehouse')&&<div className="warningbox">{t("Return selected devices to a warehouse first. Direct representative-to-representative transfers are blocked.")}</div>}{action==='assign'&&<label>{t("Receiving representative")}<select required value={rep} onChange={e=>setRep(e.target.value)}><option value="">{t("Select representative…")}</option>{data.reps.map(r=><option key={r.id} value={r.id}>{t(r.name)} · {t(r.region)}</option>)}</select>{!data.reps.length&&<small>{t("Add a representative from the Representatives page first.")}</small>}</label>}<IncidentFields action={action} value={evidence} change={setEvidence}/>{action==='maintenance'&&<ServiceDate value={serviceDue} change={setServiceDue} required={!!data.roleWorkflow}/>}
 {action==='repairFailed'&&data.roleWorkflow&&<ServiceDisposition value={disposition} change={setDisposition}/>} {(action==='warehouse'||action==='reopen'||action==='repair'&&selected.some(id=>{const device=index.devices.get(id);return device&&!serviceOrigin(data,device).rep&&!serviceOrigin(data,device).warehouse;}))&&whField}{action==='repair'&&selected.length===1&&<label>{t("Returned device serial")}<input readOnly={!!data.roleWorkflow} required maxLength={150} value={serial} onChange={e=>setSerial(e.target.value)}/>{!data.roleWorkflow&&<small>{t("Keep the existing serial for repair, or enter the replacement serial. Previous serials are preserved.")}</small>}</label>}{['maintenance','repair','repairFailed'].includes(action)&&selected.map(id=>{
   const device=index.devices.get(id)!;const condition=repairConditions[id]||currentCondition(device.condition);
   const update=(patch:Partial<Condition>)=>setRepairConditions(old=>({...old,[id]:{...condition,...patch}}));
   return <fieldset key={id}><legend><bdi>{device.serial}</bdi> · {device.model}</legend>{action!=='maintenance'&&<><ServiceFields failed={action==='repairFailed'} value={repairDrafts[id]} onChange={v=>setRepairDrafts(old=>({...old,[id]:v}))}/><ConditionDifference sent={device.service?.dispatchCondition??device.condition} current={condition}/></>}
    <div className="formgrid"><label>{t('Screen')}<select value={condition.screen} onChange={e=>update({screen:e.target.value})}>{['Good','Broken'].map(v=><option key={v} value={v}>{t(v)}</option>)}</select></label>
    <label>{t('Charger')}<select value={condition.charger?'yes':'no'} onChange={e=>update({charger:e.target.value==='yes'})}><option value="yes">{t('Included')}</option><option value="no">{t('Missing')}</option></select></label>
    <label>{t('Other damage')}<input maxLength={1000} value={condition.damage} onChange={e=>update({damage:e.target.value})}/></label></div></fieldset>;
 })}{action==='terminate'&&<div className="warningbox">{t("After approval, the device is marked returned to the bank and further movements are blocked.")}</div>}{action==='archive'&&<div className="warningbox">{t("After approval, records move to Trash. Custody and movement history remain available for restoration.")}</div>}</>}{(modal==='intake'||action&&!isIncident(action)&&action!=='reopen'&&!['archive','restore','repair','repairFailed'].includes(action)&&!(data.roleWorkflow&&['assign','warehouse','terminate','maintenance'].includes(action)))&&conditionFields}<label>{modal==='intake'?t('Delivery reference / notes'):t('Movement reference / reason')}{modal==='action'?' *':''}<textarea required={modal!=='intake'} maxLength={1500} rows={3} value={note} onChange={e=>setNote(e.target.value)} placeholder={t("Receipt number, service ticket or handover details")}/></label></>}
 <div className="modalfoot"><button type="button" onClick={()=>setModal('')} disabled={busy}>{t("Cancel")}</button>{modal==='intake'&&<button type="submit" value="another" disabled={busy||readingImport||bulk&&!intakeMatched}>{t('Submit and add another')}</button>}<button className="primary" disabled={busy||readingImport||(modal==='intake'&&bulk&&!intakeMatched)||(!demo&&loading)} type="submit">{busy?t('Saving…'):modal==='action'&&!confirmMovement?t('Review movement'):demo?t('Apply to demo'):modal==='settings'||modal==='action'&&directServiceMovement(data,actingIdentity,action)?t('Save record'):t('Submit for approval')}<CheckCircle2 size={16}/></button></div></form></section></div>}
 {current&&!modal&&<div className="overlay" onClick={()=>setDetail(null)}><section className="drawer" role="dialog" aria-modal="true" aria-label={t("Device detail")} onClick={e=>e.stopPropagation()}><div className="modalhead"><div><p className="eyebrow">{t("DEVICE RECORD")}</p><h2 className="mono">{current.tid}</h2><span className={'badge '+current.status}>{t(labels[current.status])}</span></div><button className="iconbtn" aria-label={t("Close device detail")} onClick={()=>setDetail(null)}><X/></button></div><div className="drawerbody">{!confirmed&&latestApproval.get(current.id)==='pending'&&<div className="warningbox">{t("Proposed intake record — not part of confirmed inventory.")}</div>}<div className="devicehero"><TabletSmartphone size={44}/><div><h3>{current.model}</h3><p>{t(current.bank)} · {current.serial}</p></div></div><div className="detailgrid">{[['Current location',location(current)],['Charger',current.condition.charger?'Included':'Missing'],['Screen',current.condition.screen],['Other damage',current.condition.damage||t('None recorded')]].map(([k,v])=><div key={k}><small>{t(k)}</small><b>{t(v)}</b></div>)}</div>{confirmed&&canManageSettings&&<IdentityReview key={current.id+current.updated} device={current} state={data} save={save} busy={busy}/>}<IncidentSummary value={current.incident}/><h3>{t("Serial history")}</h3><div className="serialhistory">{current.serials.map((s,i)=><span key={i} className="mono">{s}{i===current.serials.length-1&&<em>{t("current")}</em>}</span>)}</div><div className="draweractions">
  {trackedRequest&&<button onClick={()=>showRequest(trackedRequest.id)}>{t('Open request')} <b dir="ltr">{requestCode(trackedRequest)}</b></button>}
  <button onClick={()=>showActivity({device:current.id})}><History size={16}/>{t('Open device movements')}</button><button disabled={!confirmed||!movementOptions([current.id]).length||latestApproval.get(current.id)==='pending'} className="primary" onClick={()=>openAction([current.id],current.archived?'restore':'')}><ArrowLeftRight size={16}/> {t("Record movement")}</button>{confirmed&&!demo&&canView('Terminals')&&<a href={'?device='+encodeURIComponent(current.id)} target="_blank" rel="noreferrer">{t('Open device link')}</a>}<button onClick={()=>window.print()}><Printer size={16}/> {t("Print record")}</button></div><h3>{t("Device timeline")}</h3>{data.events.filter(e=>e.device===current.id).map(e=><div className={'detailevent '+requestStatus(data,e)} key={e.id}><b>{movementActionTitle(e.action)}</b>{approvalView(e)}<time>{fmt(e.at)}</time><p>{t(e.note||'No additional notes')}</p>{e.before?.status==='maintenance'&&e.after.service?.receipt&&['repair','repairFailed'].some(action=>e.action.endsWith(actions[action]))&&<ReceiptSummary receipt={e.after.service.receipt}/>}<small>{e.before?location(e.before):t('Bank')} → {location(e.after)}<br/>{e.after.serial} {t("· Charger")} {e.after.condition.charger?t('included'):t('missing')} {t("· Screen")} {t(e.after.condition.screen)}<br/>{t(e.after.condition.damage)} {t("· Recorded by")} <ActorLabel record={e}/> · {e.actorCode||t('Code not recorded')}</small></div>)}</div></section></div>}
 </>
}

