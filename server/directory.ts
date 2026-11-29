import {isStaffRole,rolePermissions,workspacePages,type Permission,type WorkspacePage} from '../src/account-permissions';
export const ownerEmail = 'omar.helmy@arrabtel.com';
export const roles = ['Viewers', 'DeviceManagers', 'FinanceManagers', 'FinanceLead', 'FinanceOfficer', 'OperationsManagers','Operations1','Operations2'] as const;
export type UserRole = typeof roles[number];
type Account = {sub:string; email:string; verified:boolean; status:string};
export type Profile = {sub:string; code:string; email:string; name:string; role:UserRole;permissions?:Permission[];allowedPages?:WorkspacePage[]};
export type DirectoryProvider = {
  lookup(email:string):Promise<Account|null>;
  create(email:string):Promise<Account>;
  invite(email:string):Promise<void>;
  requestEmailCode?(sub:string,email:string):Promise<void>;
};
export async function verifiedOwner(provider:DirectoryProvider,pinnedSub?:string) {
  const account = await provider.lookup(pinnedSub||ownerEmail);
  if(!account?.verified)return null;
  return (pinnedSub ? account.sub===pinnedSub : account.email.toLowerCase()===ownerEmail) ? account : null;
}
export async function userChange(users:Profile[], command:any, provider:DirectoryProvider) {
  const name = typeof command.name==='string' ? command.name.trim() : '';
  const email = typeof command.email==='string' ? command.email.trim().toLowerCase() : '';
  if (!name || name.length>120 || !isStaffRole(command.role) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || email===ownerEmail)
    throw Error('Enter a valid name, email and platform role.');
  const current = command.type==='editUser' && command.sub
    ? users.find(u=>u.sub===command.sub) : users.find(u=>u.email===email);
  if(command.type==='editUser'&&!current)throw Error('Account not found.');
  if(users.some(u=>u.email===email&&u.sub!==current?.sub))throw Error('Account identity conflict.');
  const pages=command.allowedPages;
  if(pages!==undefined&&(!Array.isArray(pages)||pages.some(page=>!workspacePages.includes(page))))throw Error('Invalid page permissions');
  const pageAccess=pages===undefined?{}:{allowedPages:[...new Set<WorkspacePage>(pages)]};
  const permissions=command.permissions??rolePermissions(command.role);
  if(!Array.isArray(permissions)||permissions.some(key=>!rolePermissions(command.role).includes(key)))throw Error('Invalid account permissions');
  const access=command.permissions!==undefined?{permissions}:current?.permissions?{permissions:rolePermissions(command.role)}:{};
  if(users.some(u=>u.role===command.role&&u.sub!==current?.sub))
    throw Error('This role is already assigned to an account.');
  if(command.type==='editUser'&&current?.email===email){
    return {profile:{...current,...access,...pageAccess,name,role:command.role},invite:false};
  }
  if(command.type!=='editUser' && (command.type!=='addUser' || current))throw Error('Account already managed or invalid operation.');
  const account = await provider.lookup(email) || await provider.create(email);
  if(!account.sub || account.email.toLowerCase()!==email || users.some(u=>u.sub===account.sub))throw Error('Account identity conflict.');
  return {profile:{sub:account.sub,...access,...pageAccess,code:'',email,name,role:command.role},invite:account.status==='FORCE_CHANGE_PASSWORD'};
}

export type Language = 'ar'|'en';
export type AccountPreference = {sub:string;code:string;language?:Language};

/** Allocate on a private copy. The caller commits the registry with the document ETag. */
export function prepareAccounts(source:any, ownerSub:string|null, activeSub:string){
  const accounts:AccountPreference[]=(source.accountPreferences||[]).map(a=>({...a}));
  const profiles:Profile[]=(source.users||[]).map(u=>({...u}));
  let changed=false;
  const legacyOps=profiles.filter(person=>person.role==='OperationsManagers').sort((a,b)=>a.sub.localeCompare(b.sub));
  for(const person of legacyOps){
    const free=(['Operations1','Operations2'] as const).find(role=>!profiles.some(profile=>profile.role===role));
    if(free){person.role=free;changed=true;}
  }
  const bySubject=new Map(accounts.map(account=>[account.sub,account]));
  const used=new Set<string>();
  let sequence=Number.isSafeInteger(source.accountCodeSequence)?Math.max(0,source.accountCodeSequence):0;
  function reserve(code:string|undefined){
    if(!code||!/^TA\d{3,}$/.test(code)||used.has(code))return false;
    sequence=Math.max(sequence,Number(code.slice(2)));
    used.add(code);return true;
  }
  function issue(){
    const next=sequence+1;
    if(!Number.isSafeInteger(next))throw Error('Account code sequence exhausted.');
    sequence=next;changed=true;
    const code='TA'+String(next).padStart(3,'0');
    used.add(code);return code;
  }
  for(const account of accounts)if(!reserve(account.code)){account.code='';changed=true;}
  // Reserve existing issued profile codes before allocating numbers to unmigrated users.
  for(const profile of profiles)if(!bySubject.has(profile.sub)&&reserve(profile.code)){
    const entry={sub:profile.sub,code:profile.code};
    accounts.push(entry);bySubject.set(profile.sub,entry);changed=true;
  }
  function ensure(sub:string){
    let account=bySubject.get(sub);
    if(!account){account={sub,code:issue()};accounts.push(account);bySubject.set(sub,account);}
    if(!account.code)account.code=issue();
    return account;
  }
  if(ownerSub)ensure(ownerSub);
  for(const profile of profiles){const entry=ensure(profile.sub);if(profile.code!==entry.code){profile.code=entry.code;changed=true;}}
  const active=ensure(activeSub);
  return {active,profiles,ensure,get changed(){return changed;},snapshot(){return {accountPreferences:accounts,accountCodeSequence:sequence,users:profiles};}};
}
