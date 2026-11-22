import { t as tr, useLanguage, setLanguage, type Language } from './i18n';
import React,{useEffect,useState} from 'react';
import {apiFetch,signOut} from './auth';

const titles={Viewers:'Viewer',DeviceManagers:'Device manager',OperationsManagers:'Operations manager',FinanceManagers:'Finance manager'};
type Role=keyof typeof titles;
type Profile={sub:string;code:string;email:string;name:string;role:Role};
const blank={name:'',email:'',role:'Viewers' as Role};
export default function AccountMenu({identity,onChange}:{identity:any;onChange:()=>unknown}){
 const [open,setOpen]=useState(false),[users,setUsers]=useState<Profile[]>([]),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [form,setForm]=useState(blank),[editing,setEditing]=useState(false);
 const language=useLanguage();
 const [languageError,setLanguageError]=useState(false);
 useEffect(()=>{if(identity?.preferredLanguage==='en'||identity?.preferredLanguage==='ar')setLanguage(identity.preferredLanguage)},[identity?.preferredLanguage]);
 async function saveLanguage(next:Language){
  setBusy(true);setLanguageError(false);
  try{
   const current=await apiFetch('/api/state',{});
   if(!current.ok)throw Error();
   const {revision}=await current.json();
   const result=await apiFetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,command:{type:'language',language:next}})});
   if(!result.ok)throw Error();
   setLanguage(next);await onChange();
  }catch{setLanguageError(true)}finally{setBusy(false)}
 }
 async function sync(command?:any){
  setBusy(true);setNotice('');
  try{
   const res=await apiFetch('/api/state',command?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,command})}:{});
   const value=await res.json();
   if(!res.ok)throw Error(value.error||'Unable to load accounts.');
   setRevision(value.revision);setUsers(value.users||[]);setOpen(true);
   if(command){setNotice(value.message);setEditing(false);setForm(blank);await onChange()}
  }catch(e:any){setNotice(e.message)}finally{setBusy(false)}
 }
 return <><select aria-label={tr("Language")} disabled={busy} value={language} onChange={e=>void saveLanguage(e.target.value as Language)}><option value="en">English</option><option value="ar">العربية</option></select>{languageError&&<span role="alert">{tr("Unable to save language.")}</span>}{identity?.isOwner&&<button onClick={()=>{setOpen(true);void sync()}}>{tr("Users & roles")}</button>}<button onClick={signOut}>{tr("Sign out")}</button>
 {open&&identity?.isOwner&&<div className="overlay"><section className="modal" role="dialog" aria-label={tr("Users and roles")} aria-modal="true">
 <div className="modalhead"><h2>{tr("Users & roles")}</h2><button disabled={busy} onClick={()=>setOpen(false)}>{tr("Close")}</button></div>
 <form onSubmit={e=>{e.preventDefault();void sync({...form,type:editing?'editUser':'addUser'})}}>
 <label>{tr("Name")}<input required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
 <label>{tr("Email")}<input type="email" required disabled={editing} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
 <label>{tr("Role")}<select value={form.role} onChange={e=>setForm({...form,role:e.target.value as Role})}>{Object.entries(titles).map(([id,label])=><option key={id} value={id}>{tr(label)}</option>)}</select></label>
 <button disabled={busy} className="primary">{tr(editing?'Save permissions':'Add user')}</button>{editing&&<button type="button" onClick={()=>{setEditing(false);setForm(blank)}}>{tr("Cancel edit")}</button>}
 </form><p role="status">{notice}</p><button disabled={busy} onClick={()=>sync()}>{tr("Refresh users")}</button>
 {users.map(u=><article key={u.sub}><strong>{u.name}</strong><p>{u.email} · {tr(titles[u.role])}</p><small>{u.code}</small>
 <button disabled={busy} onClick={()=>{setEditing(true);setForm({name:u.name,email:u.email,role:u.role})}}>{tr("Edit")}</button>
 <button disabled={busy} onClick={()=>sync({type:'inviteUser',sub:u.sub})}>{tr("Resend invitation")}</button></article>)}</section></div>}</>;
}
