import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import Dashboard from './dashboard';
import {initialize,signIn} from './auth';
import './style.css';
function App(){const [ready,setReady]=useState(false),[signed,setSigned]=useState(false),[error,setError]=useState('');
 useEffect(()=>{initialize().then(setSigned).catch(e=>setError(e.message)).finally(()=>setReady(true))},[]);
 if(!ready)return <div style={{padding:50}}>Loading Arrab…</div>;
 if(!signed)return <><header className="topbar"><strong>Arrab Terminal Operations</strong><button className="primary" onClick={()=>signIn().catch(e=>setError(e.message))}>Sign in</button></header><main style={{maxWidth:520,margin:'12vh auto',padding:32,background:'white',borderRadius:16}}><p className="eyebrow">ARRAB · TERMINAL OPERATIONS</p><h1>Your devices.<br/>One workspace.</h1><p>Sign in with your company account to manage inventory, custody and maintenance.</p>{error&&<p role="alert">{error}</p>}<p><small>Accounts are created by your administrator. A session lasts up to one hour. Refreshing the page requires sign-in again.</small></p></main></>;
 return <Dashboard/>;
}createRoot(document.getElementById('root')!).render(<App/>);

