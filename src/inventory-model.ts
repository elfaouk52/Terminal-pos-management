import {isIncident,isStopped} from './device-incidents';
import {deviceModels,confirmedMovement,isMaintenanceOverdue, type CustodyRequest, type Device, type Event, type Rep, type State} from './engine';
import {latestEventTimes, matchesActionDate, type DateRange} from './last-action-date';
import {requestCode} from './workflow-rules';

export const inventoryStatuses = ['warehouse', 'assigned', 'maintenance', 'terminated', 'stopped', 'other'] as const;
export type InventoryStatus = typeof inventoryStatuses[number];
export const inventoryDimensions = ['bank', 'model', 'warehouse', 'rep', 'supervisor', 'region', 'city'] as const;
export type InventoryDimension = typeof inventoryDimensions[number];
export type InventoryScope = Partial<Record<InventoryDimension, string>>;
export type StockFlag = 'available' | 'reserved' | 'missingCharger' | 'damage' | 'overdue' | 'bankEligible';

export type InventoryFilter = {
  scope?: InventoryScope;
  status?: InventoryStatus;
  flag?: StockFlag;
  approval?: string;
  query?: string;
  date?: DateRange | null;
  archived?: boolean;
};

export function inventoryStatus(device: Device): InventoryStatus {
  if(isStopped(device.status))return 'stopped';
  switch (device.status) {
    case 'warehouse': case 'assigned': case 'maintenance': case 'terminated': return device.status;
    default: return 'other';
  }
}

function hasDamage(device: Device) {
  return (device.condition.screen && device.condition.screen !== 'Good') || !!device.condition.damage?.trim();
}

export function inventoryIndex(state: State) {
  const reps = new Map(state.reps.map(person => [person.id, person]));
  const requests = new Map((state.requests || []).map(request => [request.id, request]));
  const devices = new Map(state.devices.map(device => [device.id, device]));
  const pendingByDevice = new Map<string, CustodyRequest>();
  const latestRequest = new Map<string, CustodyRequest>();
  const latestApproval = new Map<string, string>();
  const decisionTimes = new Map<string, string>();
  let proposedIntakes = 0;
  for (const request of state.requests || []) {
    const changedAt = request.allocation?.history.at(-1)?.at || request.at;
    for (const change of request.changes) {
      const id = change.after.id;
      const status = change.status ?? request.status;
      const at = change.decision?.at || changedAt;
      if (!latestRequest.has(id) || at > decisionTimes.get(id)) {
        decisionTimes.set(id, at);
        latestRequest.set(id, request);
        latestApproval.set(id, status);
      }
      if (request.status === 'pending' && status === 'pending') {
        if (devices.has(id)) pendingByDevice.set(id, request);
        else if (!change.before && request.command.type === 'intake' && !request.command.action) proposedIntakes++;
      }
    }
  }
  // A live reservation takes priority when an older request was reopened.
  for (const [id, request] of pendingByDevice) {
    latestRequest.set(id, request);
    latestApproval.set(id, 'pending');
  }
  const eventTimes = latestEventTimes(state.events);
  const tracked = state.devices.filter(device => !device.archived);
  return {supervisors:new Map(state.supervisors?.map(p=>[p.id,p])),reps, requests, devices, tracked, pendingByDevice, latestRequest, latestApproval, eventTimes, proposedIntakes};
}

export type InventoryIndex = ReturnType<typeof inventoryIndex>;

function dimensionValue(device: Device, rep: Rep | undefined, dimension: InventoryDimension) {
  switch (dimension) {
    case 'rep': return device.rep || '';
    case 'supervisor': return rep?.supervisorId||'';
    case 'region': return rep?.region || '';
    case 'city': return rep?.city || '';
    default: return device[dimension] || '';
  }
}

export function dimensionOptions(state: State, index: InventoryIndex, dimension: InventoryDimension) {
  const options = new Set(state.devices.map(device => dimensionValue(device, index.reps.get(device.rep), dimension)));
  switch (dimension) {
    case 'model': deviceModels(state).forEach(value=>options.add(value));break;
    case 'bank': state.banks.forEach(value => options.add(value)); break;
    case 'supervisor': state.supervisors?.forEach(p=>options.add(p.id)); break;
    case 'region': state.regions.forEach(value => options.add(value)); break;
    case 'warehouse': state.warehouses.forEach(value => options.add(value)); break;
    case 'rep': state.reps.forEach(value => options.add(value.id)); break;
    case 'city': state.reps.forEach(value => {if (value.city) options.add(value.city);}); break;
  }
  return [...options];
}

export function matchesFlag(device: Device, index: InventoryIndex, flag?: StockFlag, today?: string) {
  const status=inventoryStatus(device);
  if (flag && (status === 'terminated' || status === 'stopped' || status === 'other')) return false;
  switch (flag) {
    case 'available': return device.status === 'warehouse' && !index.pendingByDevice.has(device.id);
    case 'reserved': return index.pendingByDevice.has(device.id);
    case 'missingCharger': return device.condition.charger === false;
    case 'damage': return Boolean(hasDamage(device));
    case 'overdue': return isMaintenanceOverdue(device, today);
    case 'bankEligible': return !device.archived && !index.pendingByDevice.has(device.id);
    default: return true;
  }
}

const riyadhDate = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

export function filterInventory(devices: Device[], index: InventoryIndex, filter: InventoryFilter) {
  const scope = Object.entries(filter.scope || {}) as [InventoryDimension, string][];
  const query = filter.query?.trim().toLowerCase();
  const needsRepresentative = scope.some(([key]) => key === 'supervisor' || key === 'region' || key === 'city') || !!query;
  const today = filter.flag==='overdue' ? riyadhDate() : undefined;
  return devices.filter(device => {
    if (!!device.archived !== !!filter.archived || (filter.archived&&device.status==='terminated') ||
      (filter.status && inventoryStatus(device) !== filter.status) ||
      (filter.approval && index.latestApproval.get(device.id) !== filter.approval) ||
      !matchesFlag(device, index, filter.flag, today) ||
      !matchesActionDate(filter.date ?? null, index.eventTimes.get(device.id), device.updated || device.created)) return false;
    const rep = needsRepresentative ? index.reps.get(device.rep) : undefined;
    return scope.every(([key, value]) => dimensionValue(device, rep, key) === value) &&
      (!query || [device.tid, device.serial, device.model, device.bank, device.warehouse, rep?.name, rep?.code, ...device.serials]
        .some(value => value?.toLowerCase().includes(query)));
  });
}

export function stockSummary(devices: Device[], index: InventoryIndex, today = riyadhDate()) {
  const status: Record<InventoryStatus, number> = {warehouse: 0, assigned: 0, maintenance: 0, terminated: 0, stopped: 0, other: 0};
  let available = 0, reserved = 0, chargers = 0, missingChargers = 0, damaged = 0, overdue = 0;
  for (const device of devices) {
    if (device.archived) continue;
    const stage = inventoryStatus(device);
    status[stage]++;
    if (stage === 'terminated' || stage === 'stopped' || stage === 'other') continue;
    if (index.pendingByDevice.has(device.id)) reserved++;
    else if (stage === 'warehouse') available++;
    if (device.condition.charger === true) chargers++;
    if (device.condition.charger === false) missingChargers++;
    if (hasDamage(device)) damaged++;
    if (stage === 'maintenance' && isMaintenanceOverdue(device, today)) overdue++;
  }
  return {status, inCustody: status.warehouse + status.assigned + status.maintenance,
    available, reserved, chargers, missingChargers, damaged, overdue};
}

export function inventoryGroups(devices: Device[], index: InventoryIndex, dimension: InventoryDimension, configured:string[]=[]) {
  const rows = new Map<string, Device[]>(configured.map(value=>[value,[]]));
  for (const device of devices) {
    const key = dimensionValue(device, index.reps.get(device.rep), dimension);
    const group = rows.get(key);
    if (group) group.push(device);
    else rows.set(key, [device]);
  }
  const today = riyadhDate();
  return Array.from(rows, ([value, records]) => ({value, ...stockSummary(records, index, today)}))
    .sort((a, b) => b.inCustody - a.inCustody || b.status.terminated - a.status.terminated || a.value.localeCompare(b.value));
}

export const movementTypes = ['intake','assign','warehouse','maintenance','repair','terminate','inspect','lost','stolen','destroyed','reopen','archive','restore','other'] as const;
export type MovementType = typeof movementTypes[number];

export {confirmedMovement} from './engine';

export function movementType(event: Event): MovementType {
  const {before, after} = event;
  if (after.archived && !before?.archived) return 'archive';
  if (before?.archived && !after.archived) return 'restore';
  if (before?.status !== after.status) {
    if(isIncident(after.status))return after.status;
    if(before&&isStopped(before.status)&&after.status==='warehouse')return 'reopen';
    switch (after.status) {
      case 'warehouse': return !before ? 'intake' : before.status === 'maintenance' ? 'repair' : 'warehouse';
      case 'assigned': return before?.status==='maintenance'?'repair':'assign';
      case 'maintenance': return 'maintenance';
      case 'terminated': return 'terminate';
    }
  }
  return before ? 'inspect' : 'other';
}

export function movementAnalysis(events: Event[], date: DateRange | null = null, bank?: string) {
  return events.filter(event => confirmedMovement(event) &&
    (!bank || event.after.bank === bank) &&
    matchesActionDate(date, undefined, event.at));
}

export function eligibleDeviceMovement(device: Device, action: string) {
  if(isStopped(device.status))return action==='reopen'&&!device.archived;
  if(action==='reopen')return false;
  if (device.archived) return action === 'restore';
  if (action === 'archive') return true;
  if (action === 'restore' || device.status === 'terminated') return false;
  switch (action) {
    case 'assign': return device.status === 'warehouse';
    case 'warehouse': return device.status === 'assigned';
    case 'maintenance': return device.status === 'warehouse' || device.status === 'assigned';
    case 'repair': case 'repairFailed': return device.status === 'maintenance';
    default: return true;
  }
}

export type MovementFilters = {
  date?: DateRange | null;
  bank?: string;
  type?: MovementType;
  confirmed?: boolean;
  device?: string;
  request?: string;
  query?: string;
  approval?: string;
};

export function filterMovementRegister(state: State,index: InventoryIndex,filter: MovementFilters,translate=(label:string)=>label) {
  const query=filter.query?.trim().toLowerCase();
  return state.events.filter(event=>{
    if ((filter.confirmed&&!confirmedMovement(event)) || (filter.bank&&event.after.bank!==filter.bank) ||
      (filter.type&&movementType(event)!==filter.type) || (filter.device&&event.device!==filter.device) ||
      (filter.request&&event.requestId!==filter.request) || !matchesActionDate(filter.date??null,undefined,event.at)) return false;
    const request=index.requests.get(event.requestId);
    const change=request?.changes.find(change=>change.after.id===event.device);
    const status=change?(change.status??request.status):request&&event.phase?(event.phase==='requested'?'pending':event.phase):undefined;
    if(filter.approval&&status!==filter.approval)return false;
    return !query||[event.tid,event.action,translate(event.action),event.note,event.before?.serial,event.after.serial,
      event.actor,event.requestId,request&&requestCode(request)].some(value=>value?.toLowerCase().includes(query));
  });
}
