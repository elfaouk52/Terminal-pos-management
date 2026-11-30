import React,{useEffect,useState,useRef} from 'react';
import {t} from './i18n';
import {ChangePasswordButton} from './login';
import OwnerEmail from './owner-email';
import {apiFetch} from './auth';
import type {Identity} from './engine';
import {
 staffTitles,isStaffRole,type StaffRole,permissionLabels,rolePermissions,type Permission,
 workspacePages,type WorkspacePage,
} from './account-permissions';

import {editSampleAccounts,type AccountProfile as Profile} from './demo-accounts';
const blank={sub:'',name:'',email:'',role:'' as StaffRole|'',permissions:[] as Permission[],allowedPages:[...workspacePages]};
const actionGroups:{label:string;keys:Permission[]}[]=[
 {label:'Terminals',keys:['receive','bankReturn']},
 {label:'Assign',keys:['request','prepare','movement']},
 {label:'Approvals',keys:['review']},
 {label:'Representatives',keys:['representatives']},
];
const actionLabels={...permissionLabels,review:'Review and decide requests',representatives:'Manage representatives'};

export default function AccountSettings({identity,demo,onChange,training,setTraining}:{
 identity:(Identity&{isOwner?:boolean;email?:string})|null;demo:boolean;training:Profile[];setTraining:(users:Profile[])=>void;onChange:()=>Promise<void>;
}){
 const [users,setUsers]=useState<Profile[]>([]),[revision,setRevision]=useState(0);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [form,setForm]=useState(blank),[editing,setEditing]=useState(false);
 const [active,setActive]=useState(false),[loaded,setLoaded]=useState(false);
 const editor=useRef<HTMLFormElement>(null);
 const [removing,setRemoving]=useState(''),[confirmCode,setConfirmCode]=useState('');
 const focusEditor=()=>requestAnimationFrame(()=>editor.current?.querySelector('input')?.focus());
 const owner=identity?.isOwner===true&&(!demo||identity.id==='demo-Owner');
 const options=Object.entries(staffTitles);
 const ready=options.every(([role])=>users.filter(user=>user.role===role).length===1);

 async function sync(command?:Record<string,unknown>){
  setBusy(true);setNotice('');
  try{
   if(demo){
    const records=command?editSampleAccounts(training,command):training;
    if(command){setTraining(records);setEditing(false);setRemoving('');setForm(blank);setNotice('Training accounts updated.');}
    setUsers(records);setActive(true);setLoaded(true);return;
   }
   const response=await apiFetch('/api/state',command?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,command}),
   }:{});
   const value=await response.json();
   if(!response.ok)throw Error(value.error||'Unable to load accounts.');
   setRevision(value.revision);setUsers(value.users||[]);setActive(value.state.roleWorkflow===true);setLoaded(true);
   if(command){
    setRemoving('');setNotice(value.message);setEditing(false);setForm(blank);await onChange();
   }
  }catch(error){setNotice(error.message)}finally{setBusy(false)}
 }
 useEffect(()=>{if(owner)void sync()},[owner]);

 function edit(user:Profile){
  setEditing(true);setRemoving('');focusEditor();
  setForm({sub:user.sub,name:user.name,email:user.email,role:isStaffRole(user.role)?user.role:'',
   permissions:user.permissions??rolePermissions(user.role),allowedPages:user.allowedPages??[...workspacePages]});
 }

 return <div className="workspace-settings">
  <section className="panel settings-section">
   <div className="sectionhead"><h2>{t('My account')}</h2></div>
   {identity&&<dl className="account-details">
    <div><dt>{t('Name')}</dt><dd><bdi>{demo?t(identity.name):identity.name}</bdi></dd></div>
    <div><dt>{t('Email')}</dt><dd><bdi>{identity.email}</bdi></dd></div>
    <div><dt>{t('Account code')}</dt><dd><bdi>{identity.code}</bdi></dd></div>
   </dl>}
   <div className="settings-content settings-account-actions">{owner&&!demo&&<OwnerEmail onVerified={async()=>{await sync();await onChange()}}/>}{!demo&&<ChangePasswordButton/>}</div>
  </section>

  {owner&&<section className="panel settings-section">
   <div className="sectionhead"><h2>{t('Users & roles')}</h2><button disabled={busy} onClick={()=>void sync()}>{t('Refresh users')}</button></div>
   {loaded&&<div className="settings-content">
    <details><summary>{t('Role responsibilities')}</summary><div className="tablewrap"><table><thead><tr>{['Role','Initiates','Approves'].map(k=><th key={k}>{t(k)}</th>)}</tr></thead><tbody>
     <tr><td>{t('Super admin')}</td><td>{t('Access administration and recovery')}</td><td>{t('View all requests')}</td></tr>
     {options.map(([role,label])=><tr key={role}><td>{t(label)}</td><td>{t(role.startsWith('Finance')?'Bank batches and direct handovers':'Allocation requests, service and warehouse returns')}</td><td>{t(role.startsWith('Finance')?'Other Finance officer and Operations requests':'Prepared allocations')}</td></tr>)}
    </tbody></table></div></details>
    {!active&&<div className="notice"><span>{t('Configure one Finance Lead, one Finance Officer and two Operations accounts first.')}</span>
     <button disabled={busy||!ready} onClick={()=>void sync({type:'activateRoleWorkflow'})}>{t('Activate new roles')}</button></div>}
    <div className="role-owner"><strong>{t('Super admin')}</strong><span>{identity?.name} · {identity?.code}</span></div>
    {[
      {label:'Finance team',slots:options.slice(0,2)},
      {label:'Operations team',slots:options.slice(2)},
      {label:'Role assignment required',slots:users.filter(user=>!isStaffRole(user.role)).map(user=>[user.sub,'Role assignment required'])}
    ].filter(group=>group.slots.length).map(group=><section key={group.label} className="role-group">
     <h3>{t(group.label)}</h3><div className="role-slots">{group.slots.map(([role,label])=>{
      const user=users.find(person=>isStaffRole(role)?person.role===role:person.sub===role);
      return <article key={role}><h4>{t(label)}</h4>{user?<><strong>{demo?t(user.name):user.name}</strong>
       <small><bdi>{user.email}</bdi> · <bdi>{user.code}</bdi></small>
       <div className="role-actions"><button disabled={busy} onClick={()=>edit(user)}>{t('Edit user')}</button>
        {!demo&&isStaffRole(user.role)&&<button disabled={busy} onClick={()=>void sync({type:'inviteUser',sub:user.sub})}>{t('Resend invitation')}</button>}
        <button disabled={busy} className="role-remove" onClick={()=>{setConfirmCode('');setRemoving(user.sub);}}>{t('Remove user')}</button></div>
       {removing===user.sub&&<div role="alert"><p>{t('Revoke workspace access for this user?')}</p>
        <label>{t(user.code?'Enter the user code to confirm removal':'Enter the user email to confirm removal')} <bdi>{user.code||user.email}</bdi><input dir="ltr" value={confirmCode} onChange={e=>setConfirmCode(e.target.value)}/></label>
        <button disabled={busy||confirmCode.trim()!==(user.code||user.email)} onClick={()=>void sync({type:'removeUser',sub:user.sub})}>{t('Confirm removal')}</button>
        <button disabled={busy} onClick={()=>setRemoving('')}>{t('Cancel')}</button></div>}
      </>:<><small>{t('Vacant role')}</small><button disabled={busy} onClick={()=>{
       setForm({...blank,role:role as StaffRole,permissions:rolePermissions(role)});setEditing(false);setRemoving('');focusEditor();
      }}>{t('Add user')}</button></>}</article>;
     })}</div></section>)}
    <form ref={editor} onSubmit={event=>{event.preventDefault();void sync({...form,type:editing?'editUser':'addUser'});}}>
     <h3>{t(editing?'Edit user':'Add user')}</h3>
     <div className="formgrid">
      <label>{t('Name')}<input required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label>{t('Email')}<input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
      <label>{t('Role')}<select required value={form.role} onChange={e=>setForm({...form,role:e.target.value as StaffRole,permissions:rolePermissions(e.target.value)})}>
       <option value="" disabled>{t('Select…')}</option>{options.map(([role,label])=><option key={role} value={role}
        disabled={users.some(user=>user.role===role&&(!editing||user.sub!==form.sub))}>{t(label)}</option>)}
      </select></label>
     </div>
     {editing&&users.find(user=>user.sub===form.sub)?.email!==form.email.trim().toLowerCase()&&<p className="notice">{t('Changing the email transfers this role to the new account.')}</p>}
     {form.role&&<div className="settings-permissions">
      <fieldset><legend>{t('Page access')}</legend>
       <div className="permission-list">{workspacePages.map(page=><label key={page}>
        <input type="checkbox" checked={form.allowedPages.includes(page)} onChange={e=>setForm({...form,allowedPages:
         e.target.checked?[...form.allowedPages,page]:form.allowedPages.filter(value=>value!==page)})}/>{t(page)}
       </label>)}</div>
      </fieldset>
      <fieldset><legend>{t('Allowed actions')}</legend>
       {actionGroups.map(group=>{
        const keys=group.keys.filter(key=>rolePermissions(form.role).includes(key));
        return keys.length>0&&<div key={group.label}><h4>{t(group.label)}</h4>
         <div className="permission-list">{keys.map(key=><label key={key}>
          <input type="checkbox" checked={form.permissions.includes(key)} onChange={e=>setForm({...form,permissions:
           e.target.checked?[...form.permissions,key]:form.permissions.filter(value=>value!==key)})}/>{t(actionLabels[key])}
         </label>)}</div>
        </div>;
       })}
      </fieldset>
     </div>}
     <div className="settings-account-actions">
      <button disabled={busy} className="primary">{t(editing?'Save changes':'Add user')}</button>
      {editing&&<button type="button" onClick={()=>{setEditing(false);setForm(blank)}}>{t('Cancel edit')}</button>}
     </div>
    </form>
   </div>}
  </section>}
  {notice&&<p role="status" className="notice">{t(notice)}</p>}
 </div>;
}
