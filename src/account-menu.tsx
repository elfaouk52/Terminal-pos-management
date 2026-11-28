import {setLanguage,t,useLanguage,Language} from './i18n';
import {ChangePasswordButton} from './login';
import React,{useState} from 'react';
import {apiFetch,signOut} from './auth';

const titles={Viewers:'Viewer',DeviceManagers:'Device manager',OperationsManagers:'Operations manager',FinanceManagers:'Finance manager',FinanceLead:'Finance Lead',FinanceOfficer:'Finance Officer'};
type Role=keyof typeof titles;
type Profile={sub:string;code:string;email:string;name:string;role:Role};
const blank={name:'',email:'',role:'Viewers' as Role};
export default function AccountMenu({identity,onChange}:{identity:any;onChange:()=>unknown}){
 const language=useLanguage();
 React.useEffect(()=>{if(identity?.preferredLanguage)setLanguage(identity.preferredLanguage)},[identity?.id,identity?.preferredLanguage]);
 async function chooseLanguage(next:Language){
  if(!identity){setLanguage(next);return}
  setBusy(true);
  try{
   const response=await apiFetch('/api/state');const state=await response.json();
   if(!response.ok)throw Error(state.error||'Unable to load accounts.');
   const saved=await apiFetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:state.revision,command:{type:'language',language:next}})});
   const result=await saved.json();if(!saved.ok)throw Error(result.error||'Unable to save language.');
   setLanguage(next);await onChange();
  }catch(e:any){setNotice(e.message)}finally{setBusy(false)}
 }
 const [open,setOpen]=useState(false),[users,setUsers]=useState<Profile[]>([]),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [form,setForm]=useState(blank),[editing,setEditing]=useState(false);
 const [newRoles,setNewRoles]=useState(false);
 const roleOptions=Object.entries(titles).filter(([role])=>!newRoles||!['DeviceManagers','FinanceManagers'].includes(role));
 const ready=['FinanceLead','FinanceOfficer','OperationsManagers'].every(role=>users.filter(user=>user.role===role).length===(role==='OperationsManagers'?2:1));
 async function sync(command?:any){
  setBusy(true);setNotice('');
  try{
   const res=await apiFetch('/api/state',command?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,command})}:{});
   const value=await res.json();
   if(!res.ok)throw Error(value.error||'Unable to load accounts.');
   setRevision(value.revision);setUsers(value.users||[]);setNewRoles(value.state.roleWorkflow===true);setOpen(true);
   if(command){setNotice(value.message);setEditing(false);setForm(blank);await onChange()}
  }catch(e:any){setNotice(e.message)}finally{setBusy(false)}
 }
 return <><select aria-label={t('Language')} value={language} disabled={busy} onChange={e=>chooseLanguage(e.target.value as Language)}><option value="en">English</option><option value="ar">العربية</option></select>{identity&&<ChangePasswordButton/>}{notice&&!open&&<span role="status">{t(notice)}</span>}{identity?.isOwner&&<button onClick={()=>{setOpen(true);void sync()}}>{t("Users & roles")}</button>}<button onClick={signOut}>{t("Sign out")}</button>
 {open&&identity?.isOwner&&<div className="overlay"><section className="modal" role="dialog" aria-label={t("Users and roles")} aria-modal="true">
 <div className="modalhead"><div><h2>{t("Users & roles")}</h2><p>{t('Main administrator')} · {identity.name}</p></div><button disabled={busy} onClick={()=>setOpen(false)}>{t("Close")}</button></div>
 {!newRoles&&<div className="notice"><span>{t('Configure one Finance Lead, one Finance Officer and two Operations accounts first.')}</span><button disabled={busy||!ready} onClick={()=>sync({type:'activateRoleWorkflow'})}>{t('Activate new roles')}</button></div>}
 <form onSubmit={e=>{e.preventDefault();void sync({...form,type:editing?'editUser':'addUser'})}}>
 <label>{t("Name")}<input required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
 <label>{t("Email")}<input type="email" required disabled={editing} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
 <label>{t("Role")}<select value={form.role} onChange={e=>setForm({...form,role:e.target.value as Role})}>{roleOptions.map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}</select></label>
 <button disabled={busy} className="primary">{editing?t('Save permissions'):t('Add user')}</button>{editing&&<button type="button" onClick={()=>{setEditing(false);setForm(blank)}}>{t("Cancel edit")}</button>}
 </form><p role="status">{t(notice)}</p><button disabled={busy} onClick={()=>sync()}>{t("Refresh users")}</button>
 {users.map(u=><article key={u.sub}><strong>{u.name}</strong><p>{u.email} · {t(newRoles&&['DeviceManagers','FinanceManagers'].includes(u.role)?'Viewer':titles[u.role])}</p><small>{u.code}</small>
 <button disabled={busy} onClick={()=>{setEditing(true);setForm({name:u.name,email:u.email,role:roleOptions.some(([id])=>id===u.role)?u.role:'Viewers'})}}>{t("Edit")}</button>
 <button disabled={busy} onClick={()=>sync({type:'inviteUser',sub:u.sub})}>{t("Resend invitation")}</button></article>)}</section></div>}</>;
}
