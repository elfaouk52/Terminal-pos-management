import type {DirectoryProvider} from './directory';
// Lambda Node.js 22 supplies the AWS SDK v3. Resolve it only in the AWS adapter.
const moduleName='@aws-sdk/client-cognito-identity-provider';
const sdk=()=>import(moduleName);
async function send(command:string,input:Record<string,unknown>){
 const client=await sdk();
 return new client.CognitoIdentityProviderClient({}).send(new client[command]({...input,UserPoolId:process.env.USER_POOL_ID}));
}
function account(user:any){
 const attrs=Object.fromEntries((user.UserAttributes||user.Attributes||[]).map((a:any)=>[a.Name,a.Value]));
 return {sub:attrs.sub,email:attrs.email||'',verified:attrs.email_verified==='true',status:user.UserStatus};
}
export const cognito:DirectoryProvider={
 async lookup(email){try{return account(await send('AdminGetUserCommand',{Username:email}))}catch(e:any){if(e.name==='UserNotFoundException')return null;throw e}},
 async create(email){try{await send('AdminCreateUserCommand',{Username:email,MessageAction:'SUPPRESS',UserAttributes:[{Name:'email',Value:email}]});}catch(error:any){if(error.name!=='UsernameExistsException')throw error;}const result=await this.lookup(email);if(!result)throw Error('Account creation could not be verified.');return result},
 async requestEmailCode(sub,email){
  await send('AdminUpdateUserAttributesCommand',{Username:sub,UserAttributes:[{Name:'email',Value:email}]});
 },
 async invite(email){await send('AdminCreateUserCommand',{Username:email,MessageAction:'RESEND',DesiredDeliveryMediums:['EMAIL']})}
};
