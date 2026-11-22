import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eligibleQueue} from '../src/eligible-queue';
import type {CustodyRequest,Identity} from '../src/engine';

test('eligible queue counts pending devices only and leaves complete history intact',()=>{
 const reviewer:Identity={id:'reviewer',name:'Reviewer',role:'OperationsManagers'};
 const mixed={id:'mixed',actorId:'maker',status:'pending',changes:[
  {status:'approved'},{status:'pending'},{status:'pending'},{status:'rejected'}
 ]} as CustodyRequest;
 const history=[mixed,{...mixed,id:'own',actorId:reviewer.id}];
 const eligible=eligibleQueue(history,reviewer);
 assert.equal(eligible.length,1);
 assert.deepEqual(eligible[0].changes.map(c=>c.status),['pending','pending']);
 assert.equal(history[0].changes.length,4);
 assert.equal(eligibleQueue(history,null).length,0);
});
