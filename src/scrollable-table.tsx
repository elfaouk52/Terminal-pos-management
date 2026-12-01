import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {t} from './i18n';

export default function ScrollableTable({label,children}:{label:string;children:ReactNode}){
  const viewport=useRef<HTMLDivElement>(null);
  const [overflow,setOverflow]=useState(false);
  const hint=useId();
  useEffect(()=>{
    const element=viewport.current;
    if(!element)return;
    const update=()=>setOverflow(element.scrollWidth>element.clientWidth+1);
    update();
    const observer=new ResizeObserver(update);
    observer.observe(element);
    if(element.firstElementChild)observer.observe(element.firstElementChild);
    return ()=>observer.disconnect();
  },[]);
  return <>
    {overflow&&<small id={hint} className="table-scroll-hint">{t('Scroll sideways to see all columns.')}</small>}
    <div ref={viewport} className="tablewrap" role={overflow?'region':undefined} aria-label={overflow?t(label):undefined}
      aria-describedby={overflow?hint:undefined} tabIndex={overflow?0:undefined}>{children}</div>
  </>;
}
