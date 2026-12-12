export const permissionLabels = {
  receive:'Receive devices', bankReturn:'Return to bank', request:'Request devices for a representative',
  prepare:'Allocation scan', review:'Approvals', movement:'Scan movement', representatives:'Representatives',
};
export type Permission = keyof typeof permissionLabels;
export function rolePermissions(role:string):Permission[] {
  if(['FinanceLead','FinanceOfficer'].includes(role))return ['receive','bankReturn','prepare','review','movement'];
  if(['OperationsManagers','Operations1','Operations2'].includes(role))return ['request','review','movement','representatives'];
  return [];
}
export function commandPermission(c:any):Permission|undefined {
  if(c.type==='requestAllocation')return 'request';
  if(['openAllocation','submitAllocation','rejectAllocationRequest'].includes(c.type))return 'prepare';
  if(['approve','reject','checkAllocation','declinePreparedAllocation','returnAllocation','confirmAllocation'].includes(c.type))return 'review';
  if(c.type==='action')return c.action==='terminate'?'bankReturn':'movement';
  if(c.type==='intake')return 'receive';
  if(c.type==='settings'&&['repImport','reps','supervisors','staffActivity'].includes(c.kind))return 'representatives';
}
export function permitted(identity:{permissions?:Permission[]}|null|undefined,key:Permission){
  return !identity?.permissions || identity.permissions.includes(key);
}

export const staffTitles = {
  FinanceLead:'Finance officer 1', FinanceOfficer:'Finance officer 2',
  Operations1:'Operations officer 1', Operations2:'Operations officer 2',
} as const;
export type StaffRole = keyof typeof staffTitles;
export const isStaffRole = (role:unknown):role is StaffRole =>
  typeof role==='string' && Object.hasOwn(staffTitles,role);

export const workspacePages = ['Overview','Terminals','Assign','Maintenance','Representatives','Approvals','Movements','Reports','Trash','Workspace settings'] as const;
export type WorkspacePage = typeof workspacePages[number];

export function canOpenPage(identity:{allowedPages?:WorkspacePage[]}|null|undefined,page:string) {
  if(page==='Settings')return true;
  const available:readonly string[]=identity?.allowedPages??workspacePages;
  return available.includes(page);
}

export function canProcessRequest(identity:{allowedPages?:WorkspacePage[];permissions?:Permission[]}|null|undefined,action:'prepare'|'review'){
  return canOpenPage(identity,'Approvals') && (action==='review'||canOpenPage(identity,'Assign')) && permitted(identity,action);
}

export function roleTitle(role:string){
  if(isStaffRole(role))return staffTitles[role];
  switch(role){
    case 'Owner': return 'Super admin';
    case 'OperationsManagers': return 'Operations team';
    case 'DeviceManagers': return 'Device manager';
    case 'FinanceManagers': return 'Finance manager';
    default: return role;
  }
}
