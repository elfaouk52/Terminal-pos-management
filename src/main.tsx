import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import Dashboard from './dashboard';
import {initialize} from './auth';
import {Login} from './login';
import {t,useLanguage} from './i18n';
import './style.css';
import './login.css';
import './scanner-feedback.css';
import './brand.css';
import './workflow-requests.css';
import './inventory-workspace.css';

function App(){
 const [ready,setReady]=useState(false),[signed,setSigned]=useState(false),[error,setError]=useState('');
 useLanguage();
 useEffect(()=>{initialize().then(setSigned).catch(e=>setError(e.message)).finally(()=>setReady(true))},[]);
 if(!ready)return <main aria-busy="true">{t('Loading…')}</main>;
 return signed?<Dashboard/>:<Login onSigned={()=>setSigned(true)} error={error}/>;
}
createRoot(document.getElementById('root')!).render(<App/>);
