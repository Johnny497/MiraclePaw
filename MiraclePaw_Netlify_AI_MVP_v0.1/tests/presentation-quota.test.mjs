import test from 'node:test';
import assert from 'node:assert/strict';
import {ALWAYS_ON_RATE_KEY,ALWAYS_ON_RATE_LIMIT,createPresentationQuota,QUOTA_STORE} from '../netlify/lib/presentation/blob-quota.mjs';
import {deploymentApproved} from '../scripts/presentation-deploy-guard.mjs';

const start=1795867200000;
const host='deploy-preview-99--magenta-churros-99ffc3.netlify.app';
const url=`https://${host}/api/presentation-chat`;
const windowId='22222222-2222-4222-8222-222222222222';
function env(extra={}){return {CONTEXT:'deploy-preview',PRESENTATION_AI_ENABLED:'true',AI_CHAT_DISABLED:'false',AI_QUOTA_ENABLED:'true',
  PRESENTATION_PREVIEW_HOST:host,PRESENTATION_DEEPSEEK_PRICE_REVIEWED:'deepseek-flash-20261128',PRESENTATION_LOCAL_SAFETY_ACCEPTED:'true',
  PRESENTATION_QUOTA_START:String(start),PRESENTATION_QUOTA_END:String(start+600000),PRESENTATION_QUOTA_MAX_REQUESTS:'2',PRESENTATION_QUOTA_WINDOW_ID:windowId,...extra};}
// Models server-side ETag preconditions, including simultaneous callers seeing the same version.
function ledger(){let latest=null,version=0;const calls=[],rows=new Map();return {calls,get row(){return structuredClone(latest);},store:{
  async getWithMetadata(key,options){calls.push(['get',key,options]);return structuredClone(rows.get(key)??null);},
  async setJSON(key,data,condition){calls.push(['set',key,structuredClone(data),condition]);
    if(condition.onlyIfNew?rows.has(key):condition.onlyIfMatch!==rows.get(key)?.etag)return {modified:false};
    latest=structuredClone(data);const etag=String(++version);rows.set(key,{data:latest,etag});return {modified:true,etag};},
}};}
function quota(l,e=env(),clock=()=>start+1000){return createPresentationQuota({env:e,now:clock,getStore:options=>{assert.deepEqual(options,{name:QUOTA_STORE,consistency:'strong'});return l.store;}});}

test('two requests admitted; third denied across separate handler instances and redeploys',async()=>{
  const l=ledger();await quota(l).reserve(url);await quota(l).reserve(url);await assert.rejects(quota(l).reserve(url));
  assert.equal(l.row.admissions,2);assert.equal(l.row.reservedHkdCents,200);
  assert.equal(l.calls.filter(c=>c[0]==='set').length,2);
  assert.deepEqual(l.calls[0][2],{type:'json',consistency:'strong'});
  assert.deepEqual(l.calls.filter(c=>c[0]==='set').map(c=>c[3]),[{onlyIfNew:true},{onlyIfMatch:'1'}]);
});
test('simultaneous first requests cannot exceed a one-request budget',async()=>{
  const l=ledger();const e=env({PRESENTATION_QUOTA_MAX_REQUESTS:'1'});
  const results=await Promise.allSettled(Array.from({length:25},()=>quota(l,e).reserve(url)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(l.row.admissions,1);
});
test('simultaneous updates cannot spend the same ETag twice',async()=>{
  const l=ledger();await quota(l).reserve(url);
  const results=await Promise.allSettled(Array.from({length:25},()=>quota(l).reserve(url)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(l.row.admissions,2);
});
test('quota rows contain only counters and window metadata',async()=>{
  const l=ledger();await quota(l).reserve(url);
  assert.deepEqual(Object.keys(l.row).sort(),['policy','windowId','start','end','max','admissions','reservedHkdCents'].sort());
});
test('changing policy/window bounds on the same ID cannot reset counters',async()=>{
  const l=ledger();await quota(l).reserve(url);
  for(const extra of [{PRESENTATION_QUOTA_END:String(start+700000)},{PRESENTATION_QUOTA_MAX_REQUESTS:'20'}])await assert.rejects(quota(l,env(extra)).reserve(url));
  assert.equal(l.row.admissions,1);
});
test('invalid/expired/unstarted/overlong windows and oversized limits do no storage I/O',async()=>{
  for(const extra of [{PRESENTATION_QUOTA_WINDOW_ID:''},{PRESENTATION_QUOTA_MAX_REQUESTS:'21'}, {PRESENTATION_QUOTA_MAX_REQUESTS:'0'},
    {PRESENTATION_QUOTA_START:String(start+2000)},{PRESENTATION_QUOTA_END:String(start+19000)},
    {PRESENTATION_QUOTA_END:String(start+1800001)},{PRESENTATION_QUOTA_START:'NaN'}, {AI_QUOTA_ENABLED:'false'}]){
    const l=ledger();await assert.rejects(quota(l,env(extra)).reserve(url));assert.equal(l.calls.length,0);
  }
});
test('production, public URL, alternate path/query and other previews cannot use ledger',async()=>{
  const l=ledger();for(const target of [url+'?x=1',url.replace('/api/','/.netlify/functions/'),url.replace('preview-99','preview-100'),url.replace('https:','http:'),`https://magenta-churros-99ffc3.netlify.app/api/presentation-chat`])await assert.rejects(quota(l).reserve(target));
  await assert.rejects(quota(l,env({CONTEXT:'production'})).reserve(url));assert.equal(l.calls.length,0);
});
test('ambiguous successful write with lost reply burns admission and fails closed',async()=>{
  const l=ledger(),original=l.store.setJSON;l.store.setJSON=async(...args)=>{await original(...args);throw new Error('lost receipt');};
  await assert.rejects(quota(l).reserve(url));assert.equal(l.row.admissions,1);assert.equal(l.calls.filter(c=>c[0]==='set').length,1);
});
test('quota service outage or missing runtime credentials fails closed',async()=>{
  const l=ledger();l.store.getWithMetadata=async()=>{throw new Error('storage offline');};await assert.rejects(quota(l).reserve(url));assert.equal(l.row,null);
  await assert.rejects(createPresentationQuota({env:env(),now:()=>start+1000,getStore:()=>{throw new Error('missing runtime context');}}).reserve(url));
});
test('expired lease never releases model output',async()=>{
  const l=ledger();let time=start+1000;const q=quota(l,env(),()=>time);const lease=await q.reserve(url);time=start+601000;assert.throws(()=>q.assertActive(lease,0));
});

const alphaUrl='https://deploy-preview-18--magenta-churros-99ffc3.netlify.app/api/presentation-chat';
const alphaStart=Date.parse('2026-12-01T04:00:00Z');
const dayMs=24*60*60*1000;
const alphaEnv=(overrides={})=>env({PRESENTATION_QUOTA_MODE:'private-alpha',
  PRESENTATION_PREVIEW_HOST:new URL(alphaUrl).hostname,
  PRESENTATION_DEEPSEEK_PRICE_REVIEWED:'deepseek-flash-20261129-alpha-v1',
  PRESENTATION_ALPHA_START:String(alphaStart),PRESENTATION_QUOTA_WINDOW_ID:undefined,...overrides});
const stressUsage={prompt_tokens:24000,completion_tokens:420,total_tokens:24420};

test('Private Alpha allows 100 team calls per HKT day and 700 over exactly seven days',async()=>{
  const l=ledger();let time=alphaStart+1000;
  const makeQuota=()=>quota(l,alphaEnv(),()=>time);
  for(let day=0;day<7;day++){
    time=alphaStart+day*dayMs+1000;
    for(let request=0;request<100;request++){
      const lease=await makeQuota().reserve(alphaUrl);
      await makeQuota().settle(lease,stressUsage);
    }
    await assert.rejects(makeQuota().reserve(alphaUrl));
    assert.equal(l.row.dailyAdmissions,100);
  }
  assert.equal(l.row.trialAdmissions,700);
  assert.equal(l.row.budgetUsedMicroHkd,43_142_400);
  time=alphaStart+6.5*dayMs; // Eighth HKT date, still within seven elapsed days.
  await assert.rejects(makeQuota().reserve(alphaUrl));
  time=alphaStart+7*dayMs;
  const calls=l.calls.length;
  await assert.rejects(makeQuota().reserve(alphaUrl));
  assert.equal(l.calls.length,calls);
});

test('Private Alpha enforces the HK$50 cap before dispatch and releases holds only once',async()=>{
  const l=ledger(),q=quota(l,alphaEnv(),()=>alphaStart+1000);
  const leases=[];
  for(let i=0;i<19;i++)leases.push(await q.reserve(alphaUrl));
  assert.equal(l.row.budgetUsedMicroHkd,47_891_685);
  const writes=()=>l.calls.filter(([op])=>op==='set').length;
  await assert.rejects(q.reserve(alphaUrl));
  assert.equal(writes(),19);

  await q.settle(leases[0],{...stressUsage,total_tokens:1});
  assert.equal(writes(),19);
  await q.settle(leases[0],stressUsage);
  const after=l.row.budgetUsedMicroHkd;
  await q.settle(leases[0],stressUsage);
  assert.equal(l.row.budgetUsedMicroHkd,after);
  const contenders=await Promise.allSettled(Array.from({length:10},()=>q.reserve(alphaUrl)));
  assert.equal(contenders.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(l.row.trialAdmissions,20);
  assert.equal(l.row.dailyAdmissions,20);
  assert.equal(l.row.budgetUsedMicroHkd,47_953_317);
});

test('Hong Kong midnight refreshes the day and month but never the active trial total',async()=>{
  const l=ledger();
  const start=Date.parse('2026-11-29T00:00:00Z');
  const e=alphaEnv({PRESENTATION_ALPHA_START:String(start)});
  let time=Date.parse('2026-11-30T15:59:59Z');
  const makeQuota=()=>quota(l,e,()=>time);
  const last=await makeQuota().reserve(alphaUrl);
  assert.equal(l.row.day,'2026-11-30');
  time=Date.parse('2026-11-30T16:00:00Z');
  assert.throws(()=>makeQuota().assertActive(last,18000));
  assert.doesNotThrow(()=>makeQuota().assertActive(last,0));
  const first=await makeQuota().reserve(alphaUrl);
  assert.equal(l.row.day,'2026-12-01');
  assert.equal(l.row.dailyAdmissions,1);
  assert.equal(l.row.trialAdmissions,2);
  const hold=l.row.budgetUsedMicroHkd;
  await makeQuota().settle(last,stressUsage);
  assert.equal(l.row.budgetUsedMicroHkd,hold);
  await makeQuota().settle(first,stressUsage);
  assert.equal(l.row.budgetUsedMicroHkd,61_632);
});

test('Private Alpha cannot reset an active trial or reuse a stale date across deploys',async()=>{
  const l=ledger();
  const q=quota(l,alphaEnv(),()=>alphaStart+2000);
  const contenders=await Promise.allSettled(Array.from({length:20},()=>q.reserve(alphaUrl)));
  assert.equal(contenders.filter(result=>result.status==='fulfilled').length,1);
  const changed=alphaEnv({PRESENTATION_ALPHA_START:String(alphaStart+1000)});
  await assert.rejects(quota(l,changed,()=>alphaStart+2000).reserve(alphaUrl));
  const nextStart=alphaStart+7*dayMs;
  const next=alphaEnv({PRESENTATION_ALPHA_START:String(nextStart)});
  const later=quota(l,next,()=>nextStart+2000);
  await later.reserve(alphaUrl);
  assert.equal(l.row.trialAdmissions,1);
  assert.equal(l.row.pending.length,2); // A new trial in the same month retains prior spend.
  await assert.rejects(q.reserve(alphaUrl));
});

test('Private Alpha requires the exact Preview, price review, approved start and kill switches',async()=>{
  const l=ledger();
  for(const overrides of [{PRESENTATION_QUOTA_MODE:'other'},{PRESENTATION_ALPHA_START:undefined},
    {PRESENTATION_ALPHA_START:String(alphaStart+2000)},{PRESENTATION_DEEPSEEK_PRICE_REVIEWED:'deepseek-flash-20261128'},
    {AI_CHAT_DISABLED:'true'},{PRESENTATION_AI_ENABLED:'false'},{CONTEXT:'production'}]){
    await assert.rejects(quota(l,alphaEnv(overrides),()=>alphaStart+1000).reserve(alphaUrl));
  }
  const wrong=alphaEnv({PRESENTATION_PREVIEW_HOST:new URL(url).hostname});
  await assert.rejects(quota(l,wrong,()=>alphaStart+1000).reserve(url));
  assert.equal(l.calls.length,0);
});

const alwaysOnEnv=(overrides={})=>alphaEnv({PRESENTATION_QUOTA_MODE:'always-on',
  PRESENTATION_ALPHA_START:'0',PRESENTATION_DEEPSEEK_PRICE_REVIEWED:undefined,...overrides});

test('always-on mode rolls the minute and keeps accepting after 700 requests and seven days',async()=>{
  const l=ledger(),e=alwaysOnEnv();
  let time=alphaStart;
  const reserve=()=>quota(l,e,()=>time).reserve(alphaUrl);
  for(let minute=0;minute<60;minute++){
    for(let i=0;i<ALWAYS_ON_RATE_LIMIT;i++)await reserve();
    await assert.rejects(reserve(),{reason:'RATE_LIMIT'});
    time+=60000;
  }
  time+=8*dayMs;
  await reserve();
  assert.deepEqual(l.row,{timestamps:[time]});
  assert.equal(l.calls.filter(([op])=>op==='set').length,721);
  assert(l.calls.every(([,key])=>key===ALWAYS_ON_RATE_KEY));
});

test('always-on shares a rolling rate across instances and denies ambiguous writes',async()=>{
  const l=ledger(),e=alwaysOnEnv();let time=alphaStart;
  const reserve=()=>quota(l,e,()=>time).reserve(alphaUrl);
  await reserve();
  time+=1000;
  for(let i=0;i<ALWAYS_ON_RATE_LIMIT-2;i++)await reserve();
  const burst=await Promise.allSettled(Array.from({length:18},reserve));
  assert.equal(burst.filter(result=>result.status==='fulfilled').length,1);
  time+=59000;
  await reserve(); // Only the first timestamp has expired.
  assert.equal(l.row.timestamps.length,ALWAYS_ON_RATE_LIMIT);
  await assert.rejects(reserve(),{reason:'RATE_LIMIT'});

  const lost=ledger(),original=lost.store.setJSON;
  lost.store.setJSON=async(...args)=>{await original(...args);throw new Error('lost receipt');};
  await assert.rejects(quota(lost,e,()=>time).reserve(alphaUrl));
  assert.equal(lost.calls.filter(([op])=>op==='set').length,1);
});

test('always-on requires trusted preview context, the exact host and enabled safety gates',async()=>{
  const l=ledger();
  for(const overrides of [{AI_CHAT_DISABLED:'true'},{PRESENTATION_AI_ENABLED:'false'},{AI_QUOTA_ENABLED:'false'},
    {PRESENTATION_LOCAL_SAFETY_ACCEPTED:'false'},{CONTEXT:'production'}]){
    await assert.rejects(quota(l,alwaysOnEnv(overrides)).reserve(alphaUrl));
  }
  await assert.rejects(quota(l,alwaysOnEnv({PRESENTATION_PREVIEW_HOST:host})).reserve(url));
  assert.equal(l.calls.length,0);
});

test('deployment guard requires explicit approval, correct source branch and Preview context',()=>{
  const good={PRESENTATION_DEPLOY_APPROVED:'true',CONTEXT:'deploy-preview',HEAD:'presentation/deepseek-flash-demo',BRANCH:'main'};
  assert.equal(deploymentApproved(good),true);assert.equal(deploymentApproved({}),false);
  for(const override of [{PRESENTATION_DEPLOY_APPROVED:'false'},{CONTEXT:'production'},{CONTEXT:'branch-deploy'},{HEAD:'dev/phase5e5c'}])assert.equal(deploymentApproved({...good,...override}),false);
});
test('CLI build/ignore gate exit codes block deploys and do not print injected secret sentinels',async()=>{
  const {spawnSync}=await import('node:child_process');
  const base={...process.env,DEEPSEEK_API_KEY:'fictional-secret-sentinel-never-public',CONTEXT:'deploy-preview',HEAD:'presentation/deepseek-flash-demo',PRESENTATION_DEPLOY_APPROVED:'false'};
  const run=(extra,args=[])=>spawnSync(process.execPath,['scripts/presentation-deploy-guard.mjs',...args],{env:{...base,...extra},encoding:'utf8'});
  assert.equal(run({}).status,1);assert.equal(run({},['--ignore']).status,0);
  assert.equal(run({PRESENTATION_DEPLOY_APPROVED:'true'}).status,0);assert.equal(run({PRESENTATION_DEPLOY_APPROVED:'true'},['--ignore']).status,1);
  const denied=run({PRESENTATION_DEPLOY_APPROVED:'true',CONTEXT:'production'});assert.equal(denied.status,1);
  assert.doesNotMatch(denied.stdout+denied.stderr,/fictional-secret-sentinel/u);
});
