// Responses belong to the workspace generation in which they started.
export class WorkspaceSession {
 private generation=0;
 invalidate(){this.generation++}
 async run<T>(load:()=>Promise<T>,commit:(value:T)=>void){
  const generation=this.generation;
  const value=await load();
  if(generation!==this.generation)return false;
  commit(value);return true;
 }
}
