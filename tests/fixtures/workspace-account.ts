import {initialize,passwordSignIn} from '../../src/auth';
import {emptyState} from '../../src/engine';
import {applyConfirmed} from '../helpers';

// A read-only company fixture, distinct from the dashboard's editable demo.
export async function signInToFixture(restricted:boolean){
  const state=applyConfirmed(emptyState(),{type:'intake',bank:'SNB',warehouse:'Main warehouse',condition:{charger:true,screen:'Good',damage:''},
    rows:[{tid:'QA-100',serial:'QA-COMPANY-SERIAL',model:'Newland N910'}]});
  const identity={id:'qa',name:'QA Company',code:'QA-STAFF',role:'FinanceLead',allowedPages:restricted?['Overview']:undefined};
  window.fetch=async(input,options)=>{
    const url=String(input);
    if(url==='/config.json')return Response.json({clientId:'qa',region:'eu-north-1',domain:'https://example.test'});
    if(url==='https://cognito-idp.eu-north-1.amazonaws.com/'&&options?.headers&&
      new Headers(options.headers).get('X-Amz-Target')?.endsWith('.InitiateAuth')){
      return Response.json({AuthenticationResult:{AccessToken:'test-only',ExpiresIn:3600}});
    }
    if(url==='/api/state'&&(!options?.method||options.method==='GET'))return Response.json({identity,state,revision:1});
    throw Error('Unexpected request to read-only company fixture');
  };
  await initialize();
  await passwordSignIn('fixture@example.test','test-only');
}
