export const ownerEmail = 'omar.helmy@arrabtel.com';
export const roles = ['Viewers', 'DeviceManagers', 'FinanceManagers', 'OperationsManagers'] as const;
export type UserRole = typeof roles[number];
type Account = {sub:string; email:string; verified:boolean; status:string};
export type Profile = {sub:string; code:string; email:string; name:string; role:UserRole};
export type DirectoryProvider = {
  lookup(email:string):Promise<Account|null>;
  create(email:string):Promise<Account>;
  invite(email:string):Promise<void>;
};
export async function ownerSubject(provider:DirectoryProvider) {
  const account = await provider.lookup(ownerEmail);
  return account?.email.toLowerCase() === ownerEmail && account.verified ? account.sub : null;
}
export async function userChange(users:Profile[], command:any, provider:DirectoryProvider) {
  const name = typeof command.name==='string' ? command.name.trim() : '';
  const email = typeof command.email==='string' ? command.email.trim().toLowerCase() : '';
  if (!name || name.length>120 || !roles.includes(command.role) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || email===ownerEmail)
    throw Error('Enter a valid name, email and platform role.');
  const current = users.find(u=>u.email===email);
  if(command.type==='editUser'){
    if(!current)throw Error('Account not found.');
    return {profile:{...current,name,role:command.role},invite:false};
  }
  if(command.type!=='addUser' || current)throw Error('Account already managed or invalid operation.');
  const account = await provider.lookup(email) || await provider.create(email);
  if(!account.sub || account.email.toLowerCase()!==email || users.some(u=>u.sub===account.sub))throw Error('Account identity conflict.');
  return {profile:{sub:account.sub,code:'USR-'+account.sub,email,name,role:command.role},invite:account.status==='FORCE_CHANGE_PASSWORD'};
}
