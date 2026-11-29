import React,{useEffect,useState} from 'react';
import {setLanguage,t,useLanguage,type Language} from './i18n';
import {ChangePasswordButton} from './login';
import {apiFetch,signOut} from './auth';
import type {Identity} from './engine';
import {
 staffTitles,isStaffRole,type StaffRole,permissionLabels,rolePermissions,type Permission,
 workspacePages,type WorkspacePage,
} from './account-permissions';

type Profile={sub:string;code:string;email:string;name:string;permissions?:Permission[];allowedPages?:WorkspacePage[];role:string};
const blank={name:'',email:'',role:'' as StaffRole|'',permissions:[] as Permission[],allowedPages:[...workspacePages]};
const actionGroups:{label:string;keys:Permission[]}[]=[
 {label:'Terminals',keys:['receive','bankReturn']},
 {label:'Assign',keys:['request','prepare','movement']},
 {label:'Approvals',keys:['review']},
 {label:'Representatives',keys:['representatives']},
];
const actionLabels={...permissionLabels,review:'Review and decide requests',representatives:'Manage representatives'};

export default function AccountSettings({identity,demo,onChange}:{
 identity:(Identity&{isOwner?:boolean})|null;demo:boolean;onChange:()=>Promise<void>;
}){
 const language=useLanguage();
 const [users,setUsers]=useState<Profile[]>([]),[revision,setRevision]=useState(0);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [form,setForm]=useState(blank),[editing,setEditing]=useState(false);
 const [active,setActive]=useState(false),[loaded,setLoaded]=useState(false);
 const owner=!demo&&identity?.isOwner;
 const options=Object.entries(staffTitles);
 const ready=options.every(([role])=>users.filter(user=>user.role===role).length===1);

 async function sync(command?:Record<string,unknown>){
  setBusy(true);setNotice('');
  try{
   const response=await apiFetch('/api/state',command?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,command}),
   }:{});
   const value=await response.json();
   if(!response.ok)throw Error(value.error||'Unable to load accounts.');
   setRevision(value.revision);setUsers(value.users||[]);setActive(value.state.roleWorkflow===true);setLoaded(true);
   if(command){
    setNotice(value.message);setEditing(false);setForm(blank);await onChange();
   }
  }catch(error){setNotice(error.message)}finally{setBusy(false)}
 }
 useEffect(()=>{if(owner)void sync()},[owner]);

 async function chooseLanguage(next:Language){
  if(demo){setLanguage(next);return;}
  setBusy(true);setNotice('');
  try{
   const response=await apiFetch('/api/state');
   const state=await response.json();
   if(!response.ok)throw Error(state.error||'Unable to load accounts.');
   const saved=await apiFetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revision:state.revision,command:{type:'language',language:next}})});
   const result=await saved.json();
   if(!saved.ok)throw Error(result.error||'Unable to save language.');
   setRevision(result.revision);setLanguage(next);await onChange();
  }catch(error){setNotice(error.message)}finally{setBusy(false)}
 }
 function edit(user:Profile){
  setEditing(true);
  setForm({name:user.name,email:user.email,role:isStaffRole(user.role)?user.role:'',
   permissions:user.permissions??rolePermissions(user.role),allowedPages:user.allowedPages??[...workspacePages]});
 }

 return <div className="workspace-settings">
  <section className="panel settings-section">
   <div className="sectionhead"><h2>{t('My account')}</h2>{identity&&!demo&&<strong>{identity.name}</strong>}</div>
   <div className="settings-content settings-account-actions">
    <label>{t('Language')}<select value={language} disabled={busy}
     onChange={event=>void chooseLanguage(event.target.value as Language)}>
     <option value="en">English</option><option value="ar">العربية</option>
    </select></label>
    {!demo&&<><ChangePasswordButton/><button type="button" onClick={signOut}>{t('Sign out')}</button></>}
   </div>
  </section>

  {owner&&<section className="panel settings-section">
   <div className="sectionhead"><h2>{t('Users & roles')}</h2><button disabled={busy} onClick={()=>void sync()}>{t('Refresh users')}</button></div>
   {loaded&&<div className="settings-content">
    {!active&&<div className="notice"><span>{t('Configure one Finance Lead, one Finance Officer and two Operations accounts first.')}</span>
     <button disabled={busy||!ready} onClick={()=>void sync({type:'activateRoleWorkflow'})}>{t('Activate new roles')}</button></div>}
    <div className="settings-users">
     {users.map(user=><article key={user.sub}>
      <div><strong>{user.name}</strong><small dir="auto">{user.email} · {user.code}</small></div>
      <span>{t(isStaffRole(user.role)?staffTitles[user.role]:'Role assignment required')}</span>
      <button disabled={busy} onClick={()=>edit(user)}>{t('Edit')}</button>
      <button disabled={busy||!isStaffRole(user.role)} onClick={()=>void sync({type:'inviteUser',sub:user.sub})}>{t('Resend invitation')}</button>
     </article>)}
    </div>
    <form onSubmit={event=>{event.preventDefault();void sync({...form,type:editing?'editUser':'addUser'});}}>
     <h3>{t(editing?'Edit user permissions':'Add user')}</h3>
     <div className="formgrid">
      <label>{t('Name')}<input required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label>{t('Email')}<input required type="email" disabled={editing} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
      <label>{t('Role')}<select required value={form.role} onChange={e=>setForm({...form,role:e.target.value as StaffRole,permissions:rolePermissions(e.target.value)})}>
       <option value="" disabled>{t('Select…')}</option>{options.map(([role,label])=><option key={role} value={role}
        disabled={users.some(user=>user.role===role&&(!editing||user.email!==form.email))}>{t(label)}</option>)}
      </select></label>
     </div>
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
      <button disabled={busy} className="primary">{t(editing?'Save permissions':'Add user')}</button>
      {editing&&<button type="button" onClick={()=>{setEditing(false);setForm(blank)}}>{t('Cancel edit')}</button>}
     </div>
    </form>
   </div>}
  </section>}
  {notice&&<p role="status" className="notice">{t(notice)}</p>}
 </div>;
}
