const paths:Record<string,string>={
  Overview:'overview',Terminals:'devices',Assign:'devices',Maintenance:'maintenance',Representatives:'representatives',
  Approvals:'approvals',Movements:'movements',Reports:'reports',Trash:'trash','Workspace settings':'workspace',Settings:'settings',
};
export function workspaceHash(page:string){return '#/'+(paths[page]||'overview');}
export function approvalHash(reference:string){
  return workspaceHash('Approvals')+'/'+encodeURIComponent(reference);
}
export function approvalReference(hash:string){
  const match=/^#\/approvals\/([^/]+)$/.exec(hash);
  if(!match)return '';
  try{return decodeURIComponent(match[1]);}catch{return '';}
}
export function pageForURL(url:URL){
  if(approvalReference(url.hash))return 'Approvals';
  const path=url.hash.slice(1).replace(/^\//,'');
  const page=Object.keys(paths).find(key=>paths[key]===path);
  if(page)return page;
  if(url.searchParams.has('device'))return 'Terminals';
  return url.searchParams.get('view')==='settings'?'Settings':url.searchParams.get('view')==='approvals'?'Approvals':'Overview';
}
