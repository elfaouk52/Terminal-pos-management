import React from 'react';
import {ArrowLeftRight, FileText, History, LayoutDashboard, Menu, Settings, ShieldCheck, TabletSmartphone, Trash2, Users, Wrench, type LucideIcon} from 'lucide-react';
import {t} from './i18n';

const navGroups:{label:string;items:{name:string;icon:LucideIcon;caption?:string}[]}[]=[
  {label:'Operations',items:[{name:'Overview',icon:LayoutDashboard},{name:'Terminals',icon:TabletSmartphone},
    {name:'Assign',icon:ArrowLeftRight},{name:'Maintenance',icon:Wrench},{name:'Representatives',icon:Users}]},
  {label:'Monitoring',items:[{name:'Approvals',icon:ShieldCheck},{name:'Movements',icon:History},{name:'Reports',icon:FileText}]},
  {label:'ADMINISTRATION',items:[{name:'Settings',caption:'Workspace settings',icon:Settings},{name:'Trash',caption:'Trash & recovery',icon:Trash2}]},
];

const heading: Record<string,string> = {
  Overview:'Inventory control center',Terminals:'Terminal inventory',Reports:'Inventory analysis',Maintenance:'Maintenance center',
};

export default function WorkspaceShell({page,mobile,toggleMenu,navigate,canView=()=>true,queue,overdue,account,actions,children}: {
  page:string;mobile:boolean;toggleMenu:()=>void;navigate:(name:string)=>void;
  canView?:(page:string)=>boolean;queue:number;overdue:number;account:React.ReactNode;actions:React.ReactNode;children:React.ReactNode;
}) {
  return <div className="app operations-app">
    {mobile&&<button className="operations-scrim" aria-label={t('Close navigation')} onClick={toggleMenu}/>}
    <aside className={mobile?'sidebar open':'sidebar'} id="workspace-navigation">
      <div className="brand"><span className="arrab-symbol" aria-hidden="true"/><div>{t('arrab')}<span>{t('TERMINAL OPERATIONS')}</span></div></div>
      {navGroups.filter(group=>group.items.some(item=>canView(item.name))).map(group=><div className="operations-nav-group" key={group.label}>
        <p className="navlabel">{t(group.label)}</p>
        <nav aria-label={t(group.label)}>{group.items.filter(item=>canView(item.name)).map(item=><button key={item.name} className={page===item.name?'active':''}
          aria-current={page===item.name?'page':undefined} onClick={()=>navigate(item.name)}>
          <item.icon size={18}/>{t(item.caption||item.name)}
          {item.name==='Approvals'&&queue>0&&<em className="pendingmark">{queue}</em>}
          {item.name==='Maintenance'&&overdue>0&&<em>{overdue}</em>}
        </button>)}</nav>
      </div>)}
    </aside>
    <div className="main"><header className="topbar">
      <div className="breadcrumbs"><button className="mobiletoggle iconbtn" aria-label={t('Open navigation')} aria-controls="workspace-navigation"
        aria-expanded={mobile} onClick={toggleMenu}><Menu size={20}/></button><b>{t('Arrab workspace')}</b></div>
      <div className="topright">{account}</div>
    </header><main>
      <div className="heading operations-heading"><h1>{t(heading[page]||page)}</h1><div className="headingactions">{actions}</div></div>
      {children}
    </main></div>
  </div>;
}
