import React from 'react';
import {isStaffRole,roleTitle} from './account-permissions';
import {t} from './i18n';

type ActorRecord = {actor:string;actorId?:string;staffRole?:string;role?:string;actorRole?:string};

export function actorDisplay(record:ActorRecord,translate=t){
  // Older demo requests saved the translated role as the actor name. The demo
  // subject remains stable across language switches, including in history.
  const id=record.actorId;
  const demoRole=id?.startsWith('demo-')?id.slice(5):undefined;
  const numberedDemo=isStaffRole(demoRole);
  const demo=numberedDemo||id==='demo-Owner'||id==='demo-maker'||id==='demo-checker';
  const role=numberedDemo?demoRole:record.staffRole||record.role||record.actorRole;
  return {name:demo&&(record.actor==='Demo user'||record.actor.startsWith('Demo ')||/^(مسؤول|المسؤول|Finance officer|Operations officer)/.test(record.actor))?translate('Demo user'):record.actor,role:role?translate(roleTitle(role)):''};
}

export function ActorLabel({record}:{record:ActorRecord}){
  const {name,role}=actorDisplay(record);
  return <>{role&&<>{role}: </>}<bdi>{name}</bdi></>;
}
