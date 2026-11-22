import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import Dashboard from './dashboard';
import {Login} from './login';
import {initialize} from './auth';
import './style.css';
function App(){const [ready,setReady]=useState(false),[signed,setSigned]=useState(false),[error,setError]=useState('');
 useEffect(()=>{initialize().then(setSigned).catch(e=>setError(e.message)).finally(()=>setReady(true))},[]);
 if(!ready)return <div style={{padding:50}}>Loading Arrab…</div>;
 if(!signed)return <Login error={error} onSigned={()=>setSigned(true)}/>;
 return <Dashboard/>;
}createRoot(document.getElementById('root')!).render(<App/>);

