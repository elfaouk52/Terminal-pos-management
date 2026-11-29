import React,{useState} from 'react';
import {Languages, LogOut, Settings} from 'lucide-react';
import {apiFetch,signOut} from './auth';
import {setLanguage,t,useLanguage,type Language} from './i18n';
import HeaderDropdown from './header-dropdown';

export default function AccountShortcuts({demo,onSettings,onChange}:{
 demo:boolean;onSettings:()=>void;onChange:()=>Promise<void>;
}){
 const language=useLanguage();
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 async function changeLanguage(next:Language){
  if(next===language)return;
  if(demo){setLanguage(next);return;}
  setBusy(true);setError('');
  try{
   const response=await apiFetch('/api/state');
   const state=await response.json();
   if(!response.ok)throw Error(state.error||'Unable to load accounts.');
   const saved=await apiFetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revision:state.revision,command:{type:'language',language:next}})});
   const result=await saved.json();
   if(!saved.ok)throw Error(result.error||'Unable to save language.');
   setLanguage(next);await onChange();
  }catch(error){setError(error.message)}finally{setBusy(false)}
 }
 return <HeaderDropdown label={t('Account menu')} icon={<Settings size={19}/>}>
  {close=><div className="account-shortcuts">
   <label><Languages size={17}/><span>{t('Change language')}</span>
    <select value={language} disabled={busy} onChange={event=>void changeLanguage(event.target.value as Language)}>
     <option value="ar">العربية</option><option value="en">English</option>
    </select>
   </label>
   <button type="button" onClick={()=>{close();onSettings();}}><Settings size={17}/>{t('Settings')}</button>
   <button type="button" onClick={signOut}><LogOut size={17}/>{t('Sign out')}</button>
   {error&&<small role="alert">{t(error)}</small>}
  </div>}
 </HeaderDropdown>;
}
