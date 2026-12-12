import type {CustodyRequest, Device, Identity, ManagerRole, State} from './engine';

import {canOpenPage,canProcessRequest,permitted} from './account-permissions';
export const financeRoles = ['FinanceLead', 'FinanceOfficer'] as const;
export type FinanceRole = typeof financeRoles[number];
export function isFinance(role: ManagerRole | null | undefined): role is FinanceRole {
  return role === 'FinanceLead' || role === 'FinanceOfficer';
}

export const serialKey = (value: string) => value.trim().toLowerCase();
export const requestCode = (request: CustodyRequest) => request.code || 'POS-' + request.id.slice(0, 12).toUpperCase();
export const isBankReceipt = (request: CustodyRequest) => request.command.type === 'intake' && !request.command.action;
export const isBankReturn = (request: CustodyRequest) => request.command.type === 'action' && request.command.action === 'terminate';
export const isBankRequest = (request: CustodyRequest) => isBankReceipt(request) || isBankReturn(request);

export type NoticeKind = 'bankReview' | 'bankReceived' | 'bankReturned' | 'financeReview' |
  'allocationReview' | 'allocationPreparing' | 'allocationDeclined' | 'allocationReady' |
  'allocationRevision' | 'allocationApproved' | 'movementReview' | 'movementApproved' | 'movementRejected' | 'withdrawn';
export type WorkflowNotice = {
  id: string;
  requestId: string;
  kind: NoticeKind;
  at: string;
  roles: ManagerRole[];
  readBy?: string[];
  reason?: string;
  deviceCount?: number;
};

export function visibleNotices(state: State, identity: Identity) {
  if (!canOpenPage(identity,'Approvals')) return [];
  const requests=new Map(state.requests?.map(request=>[request.id,request]));
  return (state.notices||[]).filter(notice=>{
    if(requests.get(notice.requestId)?.status==='withdrawn'&&notice.kind!=='withdrawn')return false;
    if(identity.role==='Owner')return true;
    const request=requests.get(notice.requestId);
    const review=['financeReview','bankReview','movementReview'].includes(notice.kind);
    if(review&&request&&state.roleWorkflow)
      return identity.id!==request.actorId&&movementReviewers(request,state).includes(identity.role);
    return notice.roles.includes(identity.role);
  });
}

export function directServiceMovement(state:Pick<State,'roleWorkflow'>,identity:Identity|null|undefined,action:string) {
  return !!state.roleWorkflow&&identity?.role==='OperationsManagers'&&['maintenance','repair','repairFailed'].includes(action);
}

export function movementAllowed(state: State, identity: Identity | null | undefined, action: string) {
  if (!identity?.role) return false;
  if (action==='reopen')return !!state.roleWorkflow&&identity.role==='Owner';
  if (!state.roleWorkflow && ['lost','stolen','destroyed'].includes(action))return false;
  if (!state.roleWorkflow) return !isFinance(identity.role) && !(action === 'intake' && identity.role === 'OperationsManagers');
  if (action === 'intake' || action === 'terminate') return isFinance(identity.role) && permitted(identity,action==='intake'?'receive':'bankReturn');
  if (!permitted(identity,'movement')) return false;
  if (['maintenance','repair','repairFailed'].includes(action)) return directServiceMovement(state,identity,action);
  if (action === 'assign') return isFinance(identity.role);
  if (action === 'restore') return identity.role === 'Owner';
  if (action === 'archive') return identity.role==='OperationsManagers'||isFinance(identity.role);
  return identity.role === 'OperationsManagers' || isFinance(identity.role);
}

export function movementReviewers(request: CustodyRequest, state: Pick<State,'roleWorkflow'>): ManagerRole[] {
  if (!state.roleWorkflow) return ['FinanceManagers','OperationsManagers'];
  if (request.command.action==='archive'&&request.role!=='Owner') return ['Owner'];
  if (request.role==='FinanceLead') return ['FinanceOfficer'];
  if (request.role==='FinanceOfficer') return ['FinanceLead'];
  if (request.role==='OperationsManagers'||isBankRequest(request)) return [...financeRoles];
  return request.flow?['FinanceLead']:['OperationsManagers',...financeRoles];
}

export function mayDecideMovement(request: CustodyRequest, identity: Identity | null | undefined, state: Pick<State,'roleWorkflow'>) {
  return canProcessRequest(identity,'review') && !!identity?.id && identity.id!==request.actorId &&
    request.status==='pending' && !request.allocation && movementReviewers(request,state).includes(identity.role);
}

export function mayPrepareAllocation(request: CustodyRequest, identity: Identity | null | undefined) {
  const a = request.allocation;
  if (!canProcessRequest(identity,'prepare') || !a || !identity?.id || !isFinance(identity.role)) return false;
  return a.stage === 'requested' ? identity.id !== request.actorId
    : a.stage === 'revision' || (a.stage === 'preparing' && identity.id === a.preparedBy);
}

export function mayCheckAllocation(request: CustodyRequest, identity: Identity | null | undefined) {
  const a = request.allocation;
  return canProcessRequest(identity,'review') && a?.stage === 'financeCheck' && !!identity?.id && identity.role === a.reviewRole && identity.id !== a.preparedBy;
}

export function mayReviewAllocation(request: CustodyRequest, identity: Identity | null | undefined) {
  return canProcessRequest(identity,'review') && request.allocation?.stage === 'operations' && identity?.role === 'OperationsManagers' &&
    !!identity.id && identity.id !== request.allocation.preparedBy;
}

export function batchTotals(devices: Device[]) {
  const groups = new Map<string, {bank:string; model:string; devices:number; chargers:number}>();
  let chargers = 0;
  for (const device of devices) {
    const key = JSON.stringify([device.bank, device.model]);
    let group = groups.get(key);
    if (!group) {
      group = {bank: device.bank, model: device.model, devices: 0, chargers: 0};
      groups.set(key, group);
    }
    group.devices++;
    if (device.condition.charger) {
      group.chargers++;
      chargers++;
    }
  }
  return {devices: devices.length, chargers, groups: [...groups.values()]};
}

export function matchAllocationScans(request: CustodyRequest, scans: string[], excluded: string[]) {
  const expected = new Map(request.changes.map(change => [serialKey(change.after.serial), change]));
  const scanned = new Set(scans.map(serialKey));
  const exclusions = new Set(excluded.map(serialKey));
  const unexpected = [...scanned].filter(serial => !expected.has(serial) || exclusions.has(serial));
  const invalidExclusions = [...exclusions].filter(serial => !expected.has(serial));
  const missing = [...expected.keys()].filter(serial => !scanned.has(serial) && !exclusions.has(serial));
  const verified = [...expected].filter(([serial]) => scanned.has(serial) && !exclusions.has(serial)).map(([, change]) => change);
  return {unexpected, invalidExclusions, missing, verified};
}

// A review that has started cannot be erased by the submitter.
export function mayWithdraw(request:CustodyRequest,identity:Identity|null|undefined){
  if(!identity?.id || identity.id!==request.actorId || identity.role!==request.role ||
    !canOpenPage(identity,'Approvals') || request.status!=='pending' || request.decision ||
    request.changes.some(change=>change.decision || (change.status && change.status!=='pending')))return false;
  if(request.allocation)return request.allocation.stage==='requested' && permitted(identity,'request');
  return permitted(identity,isBankReceipt(request)?'receive':isBankReturn(request)?'bankReturn':'movement');
}
