import '../electron/profile';
import { app } from 'electron';
import assert from 'node:assert/strict';
import { ReadRecipes, compactWorkers } from '../electron/master/recipes';
import { exportGoal } from '../electron/master/export';
import type { ActionReceipt, MasterState, Minion, PageObservation } from '../src/master/types';

app.whenReady().then(() => {
  const recipes = new ReadRecipes();
  try {
    const page:PageObservation={url:'https://fixture.test/items/1',title:'Owned fixture',text:'Observed result',controls:[],facts:[{selector:'main',text:'Observed result'}],completeness:{complete:true,scope:'page',reasons:[]}};
    const partial:PageObservation={...page,completeness:{complete:false,scope:'page',reasons:['frame_unreadable']}};
    const capture={type:'capture' as const,fields:[{label:'Result',selector:'main'}],finish:true};
    recipes.remember('partial-only',partial,capture);
    assert.equal(recipes.find('partial-only',page),undefined,'Incomplete reads must never teach reusable complete-page recipes.');
    recipes.remember('complete',page,capture);
    assert.ok(recipes.find('complete',page));
    assert.equal(recipes.find('complete',partial),undefined,'A complete recipe must not match an incomplete current read.');
    const receipt:ActionReceipt={id:'receipt-fixture',action:'click',startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),target:{kind:'browser',minionId:'first',spaceId:'first',tabId:'tab-first',url:page.url},delivery:'delivered_unverified',retry:'unsafe',verification:{scope:'input_dispatch',applicationCommit:'not_verified'}};
    const first:Minion={id:'first',number:1,intent:{title:'First',instruction:'Read result',url:page.url,view:'desktop',readOnly:true},status:'done',activity:'Read',result:'Observed result',steps:1,visited:[page.url],receipts:[receipt]};
    const second:Minion={...first,id:'second',number:2,receipts:[]};
    const compact=compactWorkers([{minion:first,page:partial},{minion:second,page:partial}],new Set());
    assert.equal(compact.abbreviated.size,0,'Partial observations must retain each worker’s own scope and omissions.');
    assert.equal(compactWorkers([{minion:{...first,result:''},page:partial},{minion:{...second,result:''},page}],new Set()).abbreviated.size,0,'A complete worker cannot borrow an incomplete representative.');
    const context=compactWorkers([{minion:first,page}],new Set());
    assert.deepEqual(context.workers[0].receipts,[receipt],'Leader must receive actual delivery evidence.');
    const state={minions:[first],messages:[],plan:{title:'Evidence fixture',explanation:'Check delivery',intents:[],createBoard:false}} as unknown as MasterState;
    assert.match(exportGoal(state,'markdown'),/delivered_unverified/,'Readable exports must distinguish dispatch from outcome verification.');
    assert.equal(JSON.parse(exportGoal(state,'json')).minions[0].receipts[0].retry,'unsafe');
    console.log('PASS: partial observations cannot teach/reuse recipes or hide behind shared observations; Leader context and exports retain delivery evidence.');
  } catch(error) {console.error(error);process.exitCode=1;}
  finally {recipes.dispose();app.exit(process.exitCode??0);}
});
