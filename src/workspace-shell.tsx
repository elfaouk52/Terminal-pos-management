import React from 'react';
import {ArrowLeft, X, FileText, History, LayoutDashboard, Menu, Settings, ShieldCheck, TabletSmartphone, Trash2, Users, Wrench, type LucideIcon} from 'lucide-react';
import {t} from './i18n';

const navGroups:{label:string;items:{name:string;icon:LucideIcon;caption?:string}[]}[]=[
  {label:'Operations',items:[{name:'Overview',icon:LayoutDashboard},{name:'Terminals',caption:'Device register',icon:TabletSmartphone},
    {name:'Maintenance',icon:Wrench},{name:'Representatives',icon:Users}]},
  {label:'Monitoring',items:[{name:'Approvals',icon:ShieldCheck},{name:'Movements',icon:History},{name:'Reports',icon:FileText}]},
  {label:'ADMINISTRATION',items:[{name:'Workspace settings',icon:Settings},{name:'Trash',caption:'Trash & recovery',icon:Trash2}]},
];

const heading: Record<string,string> = {
  Overview:'Inventory overview',Terminals:'Device register',Assign:'Device register',Reports:'Reports',Maintenance:'Maintenance center',
};

export default function WorkspaceShell({page,mobile,toggleMenu,navigate,canView=()=>true,queue,overdue,account,actions,subtitle,onBack,children}: {
  page:string;mobile:boolean;toggleMenu:()=>void;navigate:(name:string)=>void;
  canView?:(page:string)=>boolean;queue:number;overdue:number;account:React.ReactNode;actions:React.ReactNode;subtitle?:React.ReactNode;onBack?:()=>void;children:React.ReactNode;
}) {
  const drawer=React.useRef<HTMLElement>(null);
  const opener=React.useRef<HTMLButtonElement|null>(null);
  function openMenu(event:React.MouseEvent<HTMLButtonElement>){
    opener.current=event.currentTarget;
    toggleMenu();
  }
  const toggle=React.useRef(toggleMenu);
  toggle.current=toggleMenu;
  const touch=React.useRef<number|null>(null);
  const visible=(name:string)=>canView(name)||(name==='Terminals'&&canView('Assign'));
  const destination=(name:string)=>name==='Terminals'&&!canView(name)?'Assign':name;
  const active=(name:string)=>page===name||(name==='Terminals'&&page==='Assign');
  React.useEffect(()=>{
    if(!mobile)return;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    drawer.current?.querySelector('button')?.focus();
    const close=(event:KeyboardEvent)=>{
      if(event.key==='Escape')toggle.current();
      if(event.key!=='Tab')return;
      const buttons=drawer.current?.querySelectorAll<HTMLButtonElement>('button');
      if(!buttons?.length)return;
      const first=buttons[0], last=buttons[buttons.length-1];
      if(event.shiftKey?document.activeElement===first:document.activeElement===last){
        event.preventDefault();(event.shiftKey?last:first).focus();
      }
    };
    const compact=window.matchMedia('(max-width:800px)');
    const resized=()=>{if(!compact.matches)toggle.current();};
    compact.addEventListener('change',resized);
    window.addEventListener('keydown',close);
    return()=>{
      window.removeEventListener('keydown',close);
      compact.removeEventListener('change',resized);
      document.body.style.overflow=previous;
      if(opener.current?.isConnected&&opener.current.getClientRects().length)opener.current.focus();
      else drawer.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus();
    };
  },[mobile]);
  if(onBack)return <div className="operations-app standalone-settings">
    <header className="topbar">
      <button type="button" onClick={onBack}><ArrowLeft className="settings-back-icon" size={18}/>{t('Back to workspace')}</button>
      <div className="topright">{account}</div>
    </header>
    <main><div className="heading operations-heading"><h1>{t('Settings')}</h1><div className="headingactions">{actions}</div></div>{children}</main>
  </div>;
  return <div className="app operations-app">
    {mobile&&<button className="operations-scrim" aria-label={t('Close navigation')} onClick={toggleMenu}/>}
    <aside ref={drawer} onTouchStart={e=>{touch.current=e.touches[0].clientX;}} onTouchEnd={e=>{
      if(mobile&&touch.current!==null&&(e.changedTouches[0].clientX-touch.current)*(document.dir==='rtl'?1:-1)>70)toggleMenu();
      touch.current=null;
    }} className={mobile?'sidebar open':'sidebar'} id="workspace-navigation">
      <div className="brand"><span className="brand-terminal" aria-hidden="true"><TabletSmartphone size={23}/></span><div>{t('arrab')}<span>{t('TERMINAL OPERATIONS')}</span></div></div>
      {mobile&&<button className="drawer-close" aria-label={t('Close navigation')} onClick={toggleMenu}><X size={18}/></button>}
      {navGroups.filter(group=>group.items.some(item=>visible(item.name))).map(group=><div className="operations-nav-group" key={group.label}>
        <p className="navlabel">{t(group.label)}</p>
        <nav aria-label={t(group.label)}>{group.items.filter(item=>visible(item.name)).map(item=><button key={item.name} className={active(item.name)?'active':''}
          aria-current={active(item.name)?'page':undefined} onClick={()=>navigate(destination(item.name))}>
          <item.icon size={18}/>{t(item.caption||item.name)}
          {item.name==='Approvals'&&queue>0&&<em className="pendingmark">{queue}</em>}
          {item.name==='Maintenance'&&overdue>0&&<em>{overdue}</em>}
        </button>)}</nav>
      </div>)}
    </aside>
    <div className="main" inert={mobile}><header className="topbar">
      <div className="breadcrumbs"><button className="mobiletoggle iconbtn" aria-label={t('Open navigation')} aria-controls="workspace-navigation"
        aria-expanded={mobile} onClick={openMenu}><Menu size={20}/></button><b>{t('Arrab workspace')}</b></div>
      <div className="topright">{account}</div>
    </header><main className={page==='Reports'?'reports-page':undefined}>
      <div className="heading operations-heading"><div className="page-title"><h1>{t(heading[page]||page)}</h1>{subtitle&&<p>{subtitle}</p>}</div><div className="headingactions">{actions}</div></div>
      {children}
    </main><nav className="mobile-bottom-nav" aria-label={t('Quick navigation')}>
      {navGroups.flatMap(group=>group.items).filter(item=>['Overview','Terminals','Maintenance','Approvals'].includes(item.name)&&visible(item.name)).map(item=>
        <button key={item.name} onClick={()=>navigate(destination(item.name))} aria-current={active(item.name)?'page':undefined}>
          <item.icon size={19}/>{t(item.caption||item.name)}</button>)}
      <button aria-controls="workspace-navigation" aria-expanded={mobile} onClick={openMenu}><Menu size={19}/>{t('More')}</button>
    </nav></div>
  </div>;
}
