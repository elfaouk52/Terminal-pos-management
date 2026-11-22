import React,{useState} from 'react';
import {answer,Challenge,changePassword,forgot,passwordSignIn,reset,signIn} from './auth';
type Mode='login'|'new'|'mfa'|'forgot'|'reset'|'change';
const copy:Record<string,[string,string]>={
 login:['Sign in','تسجيل الدخول'],new:['Choose a new password','اختيار كلمة مرور جديدة'],mfa:['Verify your sign-in','تأكيد تسجيل الدخول'],forgot:['Send recovery code','إرسال رمز الاستعادة'],reset:['Reset password','إعادة تعيين كلمة المرور'],change:['Change password','تغيير كلمة المرور'],email:['Email','البريد الإلكتروني'],password:['Password','كلمة المرور'],next:['New password','كلمة المرور الجديدة'],confirm:['Confirm password','تأكيد كلمة المرور'],code:['Verification code','رمز التحقق'],back:['Back to sign in','العودة لتسجيل الدخول'],cancel:['Close','إغلاق'],fallback:['Hosted sign-in','الدخول عبر صفحة المصادقة'],title:['Arrab Terminal Operations','العراب لإدارة أجهزة نقاط البيع'],policy:['Use at least six characters including a letter and a number.','استخدم ستة أحرف على الأقل تشمل حرفًا ورقمًا.'],mismatch:['Passwords do not match.','كلمتا المرور غير متطابقتين.'],success:['Password updated.','تم تحديث كلمة المرور.'],sent:['Enter the recovery code.','أدخل رمز الاستعادة.'],error:['Unable to complete the request.','تعذر إتمام الطلب.'],NotAuthorizedException:['Incorrect credentials or expired session.','بيانات الدخول غير صحيحة أو انتهت الجلسة.'],CodeMismatchException:['Incorrect code.','رمز التحقق غير صحيح.'],ExpiredCodeException:['Code expired.','انتهت صلاحية الرمز.'],hosted:['Complete this step with hosted sign-in.','تابع عبر صفحة المصادقة لإكمال هذه الخطوة.']};
function preferred(){try{const saved=localStorage.getItem('pos-language');if(saved==='ar'||saved==='en')return saved}catch{}return typeof navigator!=='undefined'&&navigator.language.startsWith('ar')?'ar':'en'}
function Form({lang,start='login',onSigned,onClose,error=''}:{lang:string;start?:Mode;onSigned?:()=>void;onClose?:()=>void;error?:string}){
 const tr=(k:string)=>(copy[k]||copy.error)[lang==='ar'?1:0];
 const [mode,setMode]=useState<Mode>(start),[email,E]=useState(''),[password,P]=useState(''),[next,N]=useState(''),[confirmation,C]=useState(''),[code,V]=useState(''),[step,S]=useState<Challenge|null>(null),[busy,B]=useState(false),[message,M]=useState(error);
 const setting=['new','reset','change'].includes(mode);
 function move(m:Mode){setMode(m);P('');N('');C('');V('');M('')}
 function handle(c:Challenge|null){S(c);if(c)move(c.name==='NEW_PASSWORD_REQUIRED'?'new':'mfa');else onSigned?.()}
 async function submit(e:React.FormEvent){e.preventDefault();if(busy)return;B(true);M('');
 try{if(setting&&next!==confirmation)throw Error('mismatch');
 switch(mode){
 case 'login':handle(await passwordSignIn(email.trim(),password));break;
 case 'new':case 'mfa':handle(await answer(step!,setting?next:code.trim()));break;
 case 'forgot':await forgot(email.trim());move('reset');M('sent');break;
 case 'reset':await reset(email.trim(),code.trim(),next);move('login');M('success');break;
 case 'change':await changePassword(password,next);move('change');M('success');break;
 }}catch(e:any){M(e.message)}finally{B(false)}}
 return <form onSubmit={submit}><h1>{tr(mode)}</h1>
 {['login','forgot','reset'].includes(mode)&&<label>{tr('email')}<input type="email" autoComplete="username" required readOnly={mode==='reset'} value={email} onChange={e=>E(e.target.value)}/></label>}
 {['login','change'].includes(mode)&&<label>{tr('password')}<input type="password" autoComplete="current-password" required value={password} onChange={e=>P(e.target.value)}/></label>}
 {['mfa','reset'].includes(mode)&&<label>{tr('code')}<input autoComplete="one-time-code" required value={code} onChange={e=>V(e.target.value)}/></label>}
 {setting&&<><label>{tr('next')}<input type="password" required autoComplete="new-password" value={next} onChange={e=>N(e.target.value)}/><small>{tr('policy')}</small></label><label>{tr('confirm')}<input type="password" required autoComplete="new-password" value={confirmation} onChange={e=>C(e.target.value)}/></label></>}
 {message&&<p role="status">{tr(message)}</p>}<button className="primary" disabled={busy}>{tr(mode)}</button>
 {mode==='login'?<button type="button" disabled={busy} onClick={()=>move('forgot')}>{tr('reset')}</button>:mode!=='change'&&<button type="button" disabled={busy} onClick={()=>move('login')}>{tr('back')}</button>}
 {mode==='login'&&<button type="button" disabled={busy} onClick={()=>signIn().catch(()=>M('error'))}>{tr('fallback')}</button>}
 {onClose&&<button type="button" disabled={busy} onClick={onClose}>{tr('cancel')}</button>}</form>
}
export function ChangePasswordButton(){const [open,O]=useState(false),lang=preferred(),text=copy.change[lang==='ar'?1:0];return <><button onClick={()=>O(true)}>{text}</button>{open&&<div className="overlay"><section className="modal" role="dialog" aria-modal="true" aria-label={text}><Form lang={lang} start="change" onClose={()=>O(false)}/></section></div>}</>}
export function Login({onSigned,error}:{onSigned:()=>void;error:string}){const [lang,L]=useState<string>(preferred);
 function toggle(){const next=lang==='ar'?'en':'ar';L(next);try{localStorage.setItem('pos-language',next)}catch{}document.documentElement.lang=next;document.documentElement.dir=next==='ar'?'rtl':'ltr'}
 return <div lang={lang} dir={lang==='ar'?'rtl':'ltr'}><header className="topbar"><strong>{copy.title[lang==='ar'?1:0]}</strong><button onClick={toggle}>{lang==='ar'?'English':'العربية'}</button></header><main className="panel" style={{maxWidth:480,margin:'8vh auto',padding:24}}><Form lang={lang} onSigned={onSigned} error={error}/></main></div>}
