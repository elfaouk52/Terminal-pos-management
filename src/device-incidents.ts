export const incidentTitles={lost:'Lost device',stolen:'Stolen device',destroyed:'Permanently damaged device'} as const;
export type IncidentKind=keyof typeof incidentTitles;
export type IncidentEvidence={emailSent?:boolean;emailSender?:string;emailAt?:string;policeReport?:string;received?:boolean};
export const isIncident=(value:string):value is IncidentKind=>Object.hasOwn(incidentTitles,value);
export const isStopped=(value:string)=>isIncident(value)||value==='outOfService'||value==='serviceDamaged';

export function incidentEvidence(kind:IncidentKind,value:IncidentEvidence={}):IncidentEvidence {
  if(kind==='lost'){
    const sender=typeof value?.emailSender==='string'?value.emailSender.trim():'';
    const at=value?.emailAt;
    if(!value?.emailSent||!sender||sender.length>150||typeof at!=='string'||!Number.isFinite(Date.parse(at))||Date.parse(at)>Date.now()+60_000)
      throw Error('Confirm the loss email, sender and sending time.');
    return {emailSent:true,emailSender:sender,emailAt:new Date(at).toISOString()};
  }
  if(kind==='stolen'){
    const report=typeof value?.policeReport==='string'?value.policeReport.trim():'';
    if(!report||report.length>150)throw Error('Enter the theft report number.');
    return {policeReport:report};
  }
  if(value?.received!==true)throw Error('Confirm physical receipt of the damaged device.');
  return {received:true};
}
