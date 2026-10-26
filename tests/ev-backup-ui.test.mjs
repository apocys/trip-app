import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvBackupUi} from '../public/ev-backup-ui.mjs';
class Surface{hidden=false;html='';classList={add(){}};listeners=new Map();querySelector(){return null;}replaceChildren(){this.html='';}set innerHTML(value){this.html=value;}get innerHTML(){return this.html;}addEventListener(name,handler){this.listeners.set(name,handler);}removeEventListener(name){this.listeners.delete(name);}}
test('non-electric trips do no backup plan, pool or fingerprint work; switching kind rechecks current facts',()=>{
 const container=new Surface(),notice=new Surface();let kind='diesel',currentReads=0,poolReads=0;
 const ui=createEvBackupUi({container,noticeContainer:notice,getKind:()=>kind,getCurrent:()=>{currentReads++;return null;},getSelection:()=>{poolReads++;return null;},getHotelOptions:()=>[],getLanguage:()=> 'en',route:async()=>null,request:async()=>null,onApply:()=>false});
 try{
  for(let i=0;i<5;i++)ui.render();assert.equal(currentReads,0);assert.equal(poolReads,0);assert.equal(container.hidden,true);assert.equal(notice.hidden,true);
  kind='ev';ui.render();assert.ok(currentReads>0);assert.ok(poolReads>0);const current=currentReads,pool=poolReads;kind='petrol';ui.render();assert.equal(currentReads,current);assert.equal(poolReads,pool);assert.equal(container.hidden,true);
 }finally{ui.destroy();}
});
