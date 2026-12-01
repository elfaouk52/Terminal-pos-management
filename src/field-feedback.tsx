import React,{useEffect,useId,useState} from 'react';
import {createPortal} from 'react-dom';
import {t,useLanguage} from './i18n';

export default function FieldFeedback(){
  useLanguage();
  const [field,setField]=useState<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement|null>(null);
  const id=useId();
  useEffect(()=>{
    function invalid(event:Event){
      const f=event.target;
      if(!(f instanceof HTMLInputElement||f instanceof HTMLSelectElement||f instanceof HTMLTextAreaElement)||!f.form)return;
      event.preventDefault();
      const first=Array.from(f.form.elements).find(element=>
        (element instanceof HTMLInputElement||element instanceof HTMLSelectElement||element instanceof HTMLTextAreaElement)
        &&element.willValidate&&!element.validity.valid);
      if(first!==f)return;
      setField(f);
      f.focus({preventScroll:true});
      f.scrollIntoView({block:'nearest'});
    }
    function reset(){setField(null);}
    document.addEventListener('invalid',invalid,true);
    document.addEventListener('input',reset,true);document.addEventListener('change',reset,true);
    return()=>{document.removeEventListener('invalid',invalid,true);document.removeEventListener('input',reset,true);document.removeEventListener('change',reset,true);};
  },[]);
  useEffect(()=>{
    if(!field)return;
    const prior=field.getAttribute('aria-describedby');
    field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',[prior,id].filter(Boolean).join(' '));
    return()=>{field.removeAttribute('aria-invalid');if(prior)field.setAttribute('aria-describedby',prior);else field.removeAttribute('aria-describedby');};
  },[field,id]);
  const label=field?.closest('label,.auth-field')||field?.parentElement;
  if(!label||!field?.isConnected)return null;
  const message=field.validity.valueMissing?'Missing required field':field.validity.typeMismatch&&field instanceof HTMLInputElement&&field.type==='email'?'Enter a valid email address.':'Check this value.';
  return createPortal(<small id={id} role="alert" className="field-error">{t(message)}</small>,label);
}
