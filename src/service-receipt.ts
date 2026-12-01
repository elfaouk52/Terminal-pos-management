export type ServiceReceipt = {
  reference?:string;
  work: string;
  operating: 'working' | 'faulty';
  costSar: number | null;
};

export function validateReceipt(input: unknown): ServiceReceipt {
  if (!input || typeof input !== 'object') throw Error('Enter the repair result for each device.');
  const {work, operating, costSar,reference} = input as Partial<ServiceReceipt>;
  if (typeof work !== 'string' || !work.trim() || work.length > 1000)
    throw Error('Describe the repair result.');
  if (operating !== 'working' && operating !== 'faulty')
    throw Error('Select the condition after service.');
  if (costSar !== null && (typeof costSar !== 'number' || !Number.isFinite(costSar) ||
      costSar < 0 || !/^\d+(\.\d{1,2})?$/.test(String(costSar)) || !Number.isSafeInteger(Math.round(costSar * 100))))
    throw Error('Enter a valid cost in SAR with up to two decimal places.');
  if(reference!==undefined&&(typeof reference!=='string'||reference.length>150))throw Error('Invalid service reference.');
  return {...(reference?.trim()?{reference:reference.trim()}:{}),work: work.trim(), operating, costSar};
}
