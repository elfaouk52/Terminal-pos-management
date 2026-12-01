import FieldFeedback from './field-feedback';
import React,{useId,useState} from 'react';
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
 'Use your workspace email and password.':'أدخل بريد العمل وكلمة المرور.',
 'Enter your workspace email to receive a reset code.':'أدخل بريد العمل لإرسال رمز الاستعادة.',
 'Enter your verification code to continue.':'أدخل رمز التحقق للمتابعة.',
 'Signing in…':'جارٍ تسجيل الدخول…','Please wait…':'يرجى الانتظار…',
 'Show':'إظهار','Hide':'إخفاء',
 'Show password':'إظهار كلمة المرور','Hide password':'إخفاء كلمة المرور',
};
function useLabels(){const language=useLanguage();return (message:string)=>language==='ar'?(ar[message]||t(message)):message}
function PasswordField({name,value,onChange,autocomplete,description}:{name:string;value:string;onChange:(value:string)=>void;autocomplete:'current-password'|'new-password';description?:string}){
 const id=useId(),label=useLabels(),[visible,setVisible]=useState(false);
 return <div className="auth-field">
  <label htmlFor={id}>{name}</label>
  <div className="auth-password">
   <input id={id} required type={visible?'text':'password'} dir="ltr" autoComplete={autocomplete}
    aria-describedby={description?id+'-help':undefined} value={value} onChange={event=>onChange(event.target.value)}/>
   <button type="button" aria-controls={id} aria-pressed={visible}
    aria-label={label(visible?'Hide password':'Show password')+': '+name}
    onClick={()=>setVisible(!visible)}>{label(visible?'Hide':'Show')}</button>
  </div>
  {description&&<p id={id+'-help'} className="auth-hint">{description}</p>}
 </div>
}
function Form({initial='login',onSigned,onClose,error=''}:{initial?:Mode;onSigned?:()=>void;onClose?:()=>void;error?:string}){
 const label=useLabels(),[mode,setMode]=useState<Mode>(initial),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[next,setNext]=useState(''),[confirmation,setConfirmation]=useState(''),[code,setCode]=useState(''),[challenge,setChallenge]=useState<Challenge|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(error);
 const formId=useId();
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
 const intro=mode==='login'?'Use your workspace email and password.':mode==='forgot'
  ?'Enter your workspace email to receive a reset code.':mode==='mfa'?'Enter your verification code to continue.':'';
 const primary=busy?(mode==='login'?'Signing in…':'Please wait…'):mode==='forgot'?'Send reset code':mode==='mfa'?'Verify':heading[mode];
 const statusMessage=['Enter the recovery code sent to your registered contact.','Password updated. Sign in with your new password.','Password changed.'].includes(message);
 return <form className="auth-form" onSubmit={submit} aria-labelledby={formId+'-title'} aria-busy={busy}>
  <div className="auth-form-heading">
   <h1 id={formId+'-title'}>{label(heading[mode])}</h1>
   {intro&&<p>{label(intro)}</p>}
  </div>
  {message&&<p className={'auth-message'+(statusMessage?' auth-message-info':'')} role={statusMessage?'status':'alert'}>{label(message)}</p>}
  <fieldset className="auth-fields" disabled={busy}>
   {['login','forgot','reset'].includes(mode)&&<div className="auth-field">
    <label htmlFor={formId+'-email'}>{label('Email')}</label>
    <input id={formId+'-email'} name="username" type="email" dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false}
     required readOnly={mode==='reset'} value={email} onChange={event=>setEmail(event.target.value)}/>
   </div>}
   {['login','change'].includes(mode)&&<PasswordField key={mode+'-password'} name={label(mode==='change'?'Current password':'Password')}
    value={password} onChange={setPassword} autocomplete="current-password"/>}
   {['reset','mfa'].includes(mode)&&<div className="auth-field">
    <label htmlFor={formId+'-code'}>{label('Verification code')}</label>
    <input id={formId+'-code'} required dir="ltr" autoComplete="one-time-code" inputMode="numeric"
     value={code} onChange={event=>setCode(event.target.value)}/>
   </div>}
   {setsPassword&&<>
    <PasswordField key={mode+'-new'} name={label('New password')} value={next} onChange={setNext}
     autocomplete="new-password" description={label(passwordRule)}/>
    <PasswordField key={mode+'-confirm'} name={label('Confirm new password')} value={confirmation}
     onChange={setConfirmation} autocomplete="new-password"/>
   </>}
  </fieldset>
  <div className="auth-actions">
   <button type="submit" className="primary auth-submit" disabled={busy}>{label(primary)}</button>
   {mode==='login'&&<button className="auth-link" type="button" disabled={busy} onClick={()=>move('forgot')}>{label('Forgot password')}</button>}
   {mode!=='login'&&mode!=='change'&&<button className="auth-link" type="button" disabled={busy}
    onClick={()=>{setChallenge(null);move('login')}}>{label('Back to sign in')}</button>}
   {onClose&&<button type="button" disabled={busy} onClick={onClose}>{label('Cancel')}</button>}
  </div>
  {(mode==='login'||mode==='mfa')&&<div className="auth-alternative">
   <button className="auth-link" type="button" disabled={busy} onClick={()=>signIn().catch(e=>setMessage(e.message))}>
    {label('Continue with hosted sign-in')}
   </button>
  </div>}
 </form>
}

export function ChangePasswordButton(){
 const [open,setOpen]=useState(false),label=useLabels();
 return <><button onClick={()=>setOpen(true)}>{label('Change password')}</button>{open&&<div className="overlay"><section className="modal auth-dialog" role="dialog" aria-modal="true" aria-label={label('Change password')}><Form initial="change" onClose={()=>setOpen(false)}/></section></div>}</>
}
export function Login({onSigned,error}:{onSigned:()=>void;error:string}){
 const language=useLanguage(),label=useLabels();
 return <div className="auth-page" dir={language==='ar'?'rtl':'ltr'}>
  <FieldFeedback/><header className="auth-header">
   <div className="auth-brand"><span className="arrab-symbol" aria-hidden="true" />
    <strong>{label('Arrab Terminal Operations')}</strong>
   </div>
   <button type="button" className="auth-language" lang={language==='ar'?'en':'ar'}
    onClick={()=>setLanguage(language==='ar'?'en':'ar')}>{language==='ar'?'English':'العربية'}</button>
  </header>
  <main className="auth-main"><section className="auth-card"><Form onSigned={onSigned} error={error}/></section></main>
 </div>
}
