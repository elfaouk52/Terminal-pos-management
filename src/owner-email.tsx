import React,{useState} from 'react';
import {apiFetch,verifyLoginEmail} from './auth';
import {t} from './i18n';

export default function OwnerEmail({onVerified}:{onVerified:()=>Promise<void>}){
 const [step,setStep]=useState<'closed'|'email'|'code'>('closed');
 const [email,setEmail]=useState(''),[code,setCode]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');

 async function sendCode(){
  const current=await apiFetch('/api/state');
  const state=await current.json();
  if(!current.ok)throw Error(state.error);
  const response=await apiFetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({revision:state.revision,command:{type:'requestOwnerEmailCode',email}})});
  const result=await response.json();
  if(!response.ok)throw Error(result.error);
  setCode('');setStep('code');setMessage('Verification code sent.');
 }
 async function submit(resend=false){
  setBusy(true);setMessage('');
  try{
   if(step==='email'||resend)await sendCode();
   else{
    await verifyLoginEmail(code);setCode('');setEmail('');setStep('closed');
    setMessage('Login email updated.');await onVerified();
   }
  }catch(error){setMessage(error.message)}finally{setBusy(false)}
 }
 return <div>{step==='closed'?<button onClick={()=>{setStep('email');setMessage('')}}>{t('Change login email')}</button>:
  <form className="settings-account-actions" onSubmit={event=>{event.preventDefault();void submit()}}>
   {step==='email'?<label>{t('New email address')}<input type="email" autoComplete="email" dir="ltr" required maxLength={254}
    value={email} disabled={busy} onChange={event=>setEmail(event.target.value)}/></label>:
    <label>{t('Email verification code')} <bdi>{email}</bdi><input required autoComplete="one-time-code" inputMode="numeric" dir="ltr"
     value={code} disabled={busy} onChange={event=>setCode(event.target.value)}/></label>}
   <button className="primary" disabled={busy}>{t(step==='email'?'Send verification code':'Confirm email')}</button>
   {step==='code'&&<button type="button" disabled={busy} onClick={()=>void submit(true)}>{t('Resend code')}</button>}
   <button type="button" disabled={busy} onClick={()=>{setStep('closed');setCode('');setMessage('')}}>{t('Cancel')}</button>
  </form>}
  {message&&<p role="status">{t(message)}</p>}
 </div>;
}
