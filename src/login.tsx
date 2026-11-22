import React,{useState} from 'react';
import {Challenge,changePassword,completeChallenge,forgotPassword,passwordRule,passwordSignIn,resetPassword,signIn} from './auth';
import {setLanguage,t,useLanguage} from './i18n';

type Mode='login'|'newPassword'|'mfa'|'forgot'|'reset'|'change';
const heading:Record<Mode,string>={login:'Sign in',newPassword:'Choose a new password',mfa:'Verify your sign-in',forgot:'Forgot password',reset:'Reset password',change:'Change password'};
const ar:Record<string,string>={
 'Arrab Terminal Operations':'العراب لإدارة أجهزة نقاط البيع','Sign in':'تسجيل الدخول','Choose a new password':'اختر كلمة مرور جديدة',
 'Verify your sign-in':'تأكيد تسجيل الدخول','Forgot password':'نسيت كلمة المرور','Reset password':'إعادة تعيين كلمة المرور','Change password':'تغيير كلمة المرور',
 'Email':'البريد الإلكتروني','Password':'كلمة المرور','Current password':'كلمة المرور الحالية','New password':'كلمة المرور الجديدة',
 'Confirm new password':'تأكيد كلمة المرور الجديدة','Verification code':'رمز التحقق','Send reset code':'إرسال رمز الاستعادة','Verify':'تحقق',
 'Back to sign in':'العودة لتسجيل الدخول','Continue with hosted sign-in':'تسجيل الدخول عبر صفحة المصادقة','Cancel':'إلغاء',
 'Passwords do not match.':'كلمتا المرور غير متطابقتين.','Password updated. Sign in with your new password.':'تم تحديث كلمة المرور. سجل الدخول بكلمة المرور الجديدة.',
 'Password changed.':'تم تغيير كلمة المرور.','Enter the recovery code sent to your registered contact.':'أدخل رمز الاستعادة المرسل إلى وسيلة الاتصال المسجلة.',
 'Enter your verification code.':'أدخل رمز التحقق الخاص بك.',[passwordRule]:'استخدم ستة أحرف على الأقل تشمل حرفًا ورقمًا.',
 'The email, password or session is incorrect.':'البريد الإلكتروني أو كلمة المرور غير صحيحة أو انتهت الجلسة.',
 'The verification code is incorrect.':'رمز التحقق غير صحيح.','The verification code has expired.':'انتهت صلاحية رمز التحقق.',
 'Too many attempts. Try again later.':'تجاوزت عدد المحاولات المسموح. حاول لاحقًا.',
 'Reset your password to sign in.':'أعد تعيين كلمة المرور لتسجيل الدخول.',
 'The request could not be completed. Try again or contact the owner.':'تعذر إتمام الطلب. حاول مجددًا أو تواصل مع مالك النظام.',
 'Continue with hosted sign-in to complete this security step.':'تابع من خلال صفحة المصادقة لإكمال خطوة الأمان.',
 'Sign in again to change your password.':'سجل الدخول مرة أخرى لتغيير كلمة المرور.',
 'Sign-in settings are unavailable.':'تعذر تحميل إعدادات تسجيل الدخول.',
 'Unable to load sign-in settings.':'تعذر تحميل إعدادات تسجيل الدخول.',
 'Unable to complete sign-in. Please retry.':'تعذر إكمال تسجيل الدخول. حاول مجددًا.',
 'Invalid sign-in session. Please sign in again.':'جلسة تسجيل الدخول غير صالحة. سجل الدخول مرة أخرى.',
 'Sign-in was not completed. Please retry.':'لم يكتمل تسجيل الدخول. حاول مجددًا.',
 'Failed to fetch':'تعذر الاتصال بخدمة المصادقة.',
};
function useLabels(){const language=useLanguage();return (message:string)=>language==='ar'?(ar[message]||t(message)):message}
function Form({initial='login',onSigned,onClose,error=''}:{initial?:Mode;onSigned?:()=>void;onClose?:()=>void;error?:string}){
 const label=useLabels(),[mode,setMode]=useState<Mode>(initial),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[next,setNext]=useState(''),[confirmation,setConfirmation]=useState(''),[code,setCode]=useState(''),[challenge,setChallenge]=useState<Challenge|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(error);
 const setsPassword=['newPassword','reset','change'].includes(mode);
 function move(target:Mode){setMode(target);setPassword('');setNext('');setConfirmation('');setCode('');setMessage('')}
 function handleResult(value:Challenge|null){
  setChallenge(value);if(!value){onSigned?.();return}
  move(value.name==='NEW_PASSWORD_REQUIRED'?'newPassword':'mfa');
 }
 async function submit(event:React.FormEvent){
  event.preventDefault();if(busy)return;setBusy(true);setMessage('');
  try{
   if(setsPassword&&next!==confirmation)throw Error('Passwords do not match.');
   switch(mode){
    case 'login':handleResult(await passwordSignIn(email,password));break;
    case 'newPassword':case 'mfa':handleResult(await completeChallenge(challenge!,setsPassword?next:code));break;
    case 'forgot':await forgotPassword(email);move('reset');setMessage('Enter the recovery code sent to your registered contact.');break;
    case 'reset':await resetPassword(email,code,next);move('login');setMessage('Password updated. Sign in with your new password.');break;
    case 'change':await changePassword(password,next);move('change');setMessage('Password changed.');break;
   }
  }catch(e:any){setMessage(e.message)}finally{setBusy(false)}
 }
 return <form onSubmit={submit}><h1>{label(heading[mode])}</h1>
 {['login','forgot','reset'].includes(mode)&&<label>{label('Email')}<input type="email" dir="ltr" autoComplete="username" required readOnly={mode==='reset'} value={email} onChange={e=>setEmail(e.target.value)}/></label>}
 {['login','change'].includes(mode)&&<label>{label(mode==='change'?'Current password':'Password')}<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>}
 {['reset','mfa'].includes(mode)&&<label>{label('Verification code')}<input required autoComplete="one-time-code" inputMode="numeric" value={code} onChange={e=>setCode(e.target.value)}/></label>}
 {setsPassword&&<><label>{label('New password')}<input required type="password" autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)}/><small>{label(passwordRule)}</small></label>
 <label>{label('Confirm new password')}<input required type="password" autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label></>}
 {message&&<p role="status">{label(message)}</p>}
 <div className="modalfoot"><button type="submit" className="primary" disabled={busy}>{label(mode==='forgot'?'Send reset code':mode==='mfa'?'Verify':heading[mode])}</button>
 {mode==='login'&&<button type="button" disabled={busy} onClick={()=>move('forgot')}>{label('Forgot password')}</button>}
 {mode!=='login'&&mode!=='change'&&<button type="button" disabled={busy} onClick={()=>{setChallenge(null);move('login')}}>{label('Back to sign in')}</button>}
 {onClose&&<button type="button" disabled={busy} onClick={onClose}>{label('Cancel')}</button>}</div>
 {(mode==='login'||mode==='mfa')&&<button className="textbutton" type="button" disabled={busy} onClick={()=>signIn().catch(e=>setMessage(e.message))}>{label('Continue with hosted sign-in')}</button>}
 </form>
}
export function ChangePasswordButton(){
 const [open,setOpen]=useState(false),label=useLabels();
 return <><button onClick={()=>setOpen(true)}>{label('Change password')}</button>{open&&<div className="overlay"><section className="modal" role="dialog" aria-modal="true" aria-label={label('Change password')}><Form initial="change" onClose={()=>setOpen(false)}/></section></div>}</>
}
export function Login({onSigned,error}:{onSigned:()=>void;error:string}){
 const language=useLanguage(),label=useLabels();
 return <div dir={language==='ar'?'rtl':'ltr'}><header className="topbar"><strong>{label('Arrab Terminal Operations')}</strong><button onClick={()=>setLanguage(language==='ar'?'en':'ar')}>{language==='ar'?'English':'العربية'}</button></header>
 <main className="panel" style={{maxWidth:500,margin:'8vh auto',padding:28}}><Form onSigned={onSigned} error={error}/></main></div>
}
