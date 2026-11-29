import React,{useEffect,useId,useRef,useState} from 'react';

export default function HeaderDropdown({label,icon,badge=0,onOpen,children}:{
 label:string;icon:React.ReactNode;badge?:number;onOpen?:()=>void;children:(close:()=>void)=>React.ReactNode;
}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 const button=useRef<HTMLButtonElement>(null);
 const id=useId();

 useEffect(()=>{
  if(!open)return;
  function dismiss(event:PointerEvent){
   if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);
  }
  function escape(event:KeyboardEvent){
   if(event.key!=='Escape')return;
   setOpen(false);button.current?.focus();
  }
  document.addEventListener('pointerdown',dismiss);
  document.addEventListener('keydown',escape);
  return ()=>{
   document.removeEventListener('pointerdown',dismiss);
   document.removeEventListener('keydown',escape);
  };
 },[open]);

 return <div className="header-dropdown" ref={root}>
  <button type="button" className="iconbtn header-dropdown-trigger" ref={button} aria-label={label}
   aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{
    setOpen(!open);
    if(!open)onOpen?.();
   }}>
   {icon}{badge>0&&<span aria-hidden="true" className="header-unread">{badge}</span>}
  </button>
  {open&&<div id={id} className="header-dropdown-panel">{children(()=>setOpen(false))}</div>}
 </div>;
}
