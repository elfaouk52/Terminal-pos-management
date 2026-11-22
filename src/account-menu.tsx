import {ChangePasswordButton} from './login';
import React,{useState} from 'react';
import {apiFetch,signOut} from './auth';

const titles={Viewers:'Viewer',DeviceManagers:'Device manager',OperationsManagers:'Operations manager',FinanceManagers:'Finance manager'};
type Role=keyof typeof titles;
type Profile={sub:string;code:string;email:string;name:string;role:Role};
const blank={name:'',email:'',role:'Viewers' as Role};
export default function AccountMenu({identity,onChange}:{identity:any;onChange:()=>unknown}){
 const [open,setOpen]=useState(false),[users,setUsers]=useState<Profile[]>([]),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [form,setForm]=useState(blank),[editing,setEditing]=useState(false);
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
 return <>{identity?.isOwner&&<button onClick={()=>{setOpen(true);void sync()}}>Users & roles</button>}<ChangePasswordButton/><button onClick={signOut}>Sign out</button>
 {open&&identity?.isOwner&&<div className="overlay"><section className="modal" role="dialog" aria-label="Users and roles" aria-modal="true">
 <div className="modalhead"><h2>Users & roles</h2><button disabled={busy} onClick={()=>setOpen(false)}>Close</button></div>
 <form onSubmit={e=>{e.preventDefault();void sync({...form,type:editing?'editUser':'addUser'})}}>
 <label>Name<input required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
 <label>Email<input type="email" required disabled={editing} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
 <label>Role<select value={form.role} onChange={e=>setForm({...form,role:e.target.value as Role})}>{Object.entries(titles).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
 <button disabled={busy} className="primary">{editing?'Save permissions':'Add user'}</button>{editing&&<button type="button" onClick={()=>{setEditing(false);setForm(blank)}}>Cancel edit</button>}
 </form><p role="status">{notice}</p><button disabled={busy} onClick={()=>sync()}>Refresh users</button>
 {users.map(u=><article key={u.sub}><strong>{u.name}</strong><p>{u.email} · {titles[u.role]}</p><small>{u.code}</small>
 <button disabled={busy} onClick={()=>{setEditing(true);setForm({name:u.name,email:u.email,role:u.role})}}>Edit</button>
 <button disabled={busy} onClick={()=>sync({type:'inviteUser',sub:u.sub})}>Resend invitation</button></article>)}</section></div>}</>;
}
