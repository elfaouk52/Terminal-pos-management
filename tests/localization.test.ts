import assert from 'node:assert/strict';
import test from 'node:test';
import {setLanguage,t,translateMessage,workspaceLocale} from '../src/i18n';
import {actions,labels} from '../src/engine';

test('Arabic renders inventory, custody actions and approval labels without changing their identifiers',()=>{
 try{
  setLanguage('ar');
  for(const label of [...Object.values(labels),...Object.values(actions),'pending','approved','rejected','Good','Cracked','Broken','FinanceManagers','Show all requests','Known devices','Email reviewers']){
   assert.match(t(label),/[\u0600-\u06ff]/u,label);
  }
  assert.equal(labels.warehouse,'In warehouse');
  assert.equal(t('Newland N950'),'Newland N950');
  assert.equal(workspaceLocale(),'ar-SA-u-ca-gregory-nu-latn');
 }finally{setLanguage('en')}
 assert.equal(t('Known devices'),'Known devices');
});

test('Arabic scanner errors keep the original terminal identifier',()=>{
 try{
  setLanguage('ar');
  assert.equal(translateMessage('TID already exists: 001234'),'رقم الجهاز مسجّل مسبقًا: 001234');
 }finally{setLanguage('en')}
});
