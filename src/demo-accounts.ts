import {staffTitles,workspacePages,isStaffRole,rolePermissions,type WorkspacePage,type Permission} from './account-permissions';
export type AccountProfile={sub:string;code:string;email:string;name:string;permissions?:Permission[];allowedPages?:WorkspacePage[];role:string};
export function sampleAccounts():AccountProfile[]{
  return Object.keys(staffTitles).map((role,i)=>({sub:'demo-'+role,code:'DEMO-'+(i+1),email:'staff'+(i+1)+'@example.test',name:'Demo user',role,
    permissions:rolePermissions(role),allowedPages:[...workspacePages]}));
}
export function editSampleAccounts(users:AccountProfile[],command:Record<string,unknown>):AccountProfile[]{
  const existing=users.find(user=>user.sub===command.sub);
  if(command.type==='removeUser'){
    if(!existing)throw Error('User not found');
    return users.filter(user=>user!==existing);
  }
  if(command.type!=='addUser'&&command.type!=='editUser')throw Error('Invalid operation');
  if(command.type==='editUser'&&!existing)throw Error('User not found');
  const name=String(command.name??'').trim(),email=String(command.email??'').trim().toLowerCase(),role=command.role;
  if(!isStaffRole(role)||!name||!email)throw Error('Complete all required fields.');
  if(users.some(user=>user!==existing&&(user.role===role||user.email===email)))throw Error('This role or email is already in use.');
  const id=existing?.sub||'demo-user-'+crypto.randomUUID();
  return [...users.filter(user=>user!==existing),{sub:id,role,email,name,
    code:existing?.code||'DEMO-'+id.slice(-6).toUpperCase(),permissions:rolePermissions(role).filter(key=>(command.permissions as Permission[])?.includes(key)),
    allowedPages:workspacePages.filter(page=>(command.allowedPages as WorkspacePage[])?.includes(page))}];
}
