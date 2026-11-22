import {t,translateMessage} from './i18n';
import React,{useRef,useState} from 'react';

export type ReviewEmail={status:'sent'|'draft'|'unknown';mailto?:string};
type Props={requestIds:string[];send:(ids:string[])=>Promise<ReviewEmail>;onClose:()=>void};

export default function ReviewNotification({requestIds,send,onClose}:Props){
 const lock=useRef(false);
 const [busy,setBusy]=useState(false),[result,setResult]=useState<ReviewEmail|null>(null),[error,setError]=useState('');
 async function notify(){
  if(lock.current)return;
  lock.current=true;setBusy(true);
  try{setResult(await send(requestIds))}
  catch(e){setError(e instanceof Error?e.message:'Email delivery could not be confirmed.')}
  finally{setBusy(false)}
 }
 return <div className="overlay"><section className="modal" role="dialog" aria-modal="true" aria-label={t("Notify reviewers")}>
 <div className="modalhead"><h2>{t("Notify reviewers")}</h2></div>
 <div className="modalbody">
 {!result&&!error&&<p>{t("Your requests are saved for approval. Would you like to email the reviewers?")}</p>}
 {result?.status==='sent'&&<p role="status">{t("Review email sent.")}</p>}
 {result?.status==='draft'&&<p>{t("Your review email is ready to send.")} {result.mailto?.startsWith('mailto:')&&<a href={result.mailto}>{t("Open email app")}</a>}</p>}
 {result?.status==='unknown'&&<p role="status">{t("Email delivery could not be confirmed. Your requests are saved.")}</p>}
 {error&&<p role="alert">{translateMessage(error)}</p>}
 </div><div className="modalfoot"><button disabled={busy} onClick={onClose}>{result||error?t('Close'):t('Not now')}</button>
 {!result&&!error&&<button className="primary" disabled={busy} onClick={notify}>{busy?t('Sending…'):t('Email reviewers')}</button>}</div>
 </section></div>
}
