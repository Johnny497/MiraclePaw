import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createPresentationHandler,config} from '../netlify/functions/presentation-chat.mjs';
import {generateDeepSeekPresentation,APPROVED_BASE_URL,APPROVED_MODEL} from '../netlify/lib/presentation/deepseek-transport.mjs';
import {PRESENTATION_ROLE} from '../netlify/lib/presentation/role.mjs';
import {ALPHA_MODE,ALPHA_PRICE_ATTESTATION,ALPHA_PREVIEW_HOST} from '../netlify/lib/presentation/alpha-quota.mjs';

const host='deploy-preview-99--magenta-churros-99ffc3.netlify.app';
const url=`https://${host}/api/presentation-chat`;
const now=1764230400000;
function env(overrides={}){return {CONTEXT:'deploy-preview',PRESENTATION_AI_ENABLED:'true',AI_CHAT_DISABLED:'false',
  DEMO_PASSCODE:'fictional-demo-passcode',DEEPSEEK_API_KEY:'fictional-key-not-real',DEEPSEEK_BASE_URL:APPROVED_BASE_URL,DEEPSEEK_MODEL:APPROVED_MODEL,
  PRESENTATION_PREVIEW_HOST:host,PRESENTATION_DEEPSEEK_PRICE_REVIEWED:'deepseek-flash-20261128',PRESENTATION_QUOTA_WINDOW_ID:'22222222-2222-4222-8222-222222222222',PRESENTATION_QUOTA_START:String(now-10000),PRESENTATION_QUOTA_END:String(now+600000),PRESENTATION_QUOTA_MAX_REQUESTS:'20',PRESENTATION_LOCAL_SAFETY_ACCEPTED:'true',AI_QUOTA_ENABLED:'true',
  ...overrides};}
function deepseekResponse(reply='我喺度陪你。'){return new Response(JSON.stringify({object:'chat.completion',model:APPROVED_MODEL,choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:reply}}]}),{status:200,headers:{'content-type':'application/json'}});}
function request(message='今日想傾下天氣',history=[],code='fictional-demo-passcode',target=url){return new Request(target,{method:'POST',headers:{'content-type':'application/json','x-demo-passcode':code},body:JSON.stringify({message,history})});}
function setup(options={}){const calls=[];const e=options.env||env();let row=null,version=0;
  const store={getWithMetadata:async()=>{calls.push(['read-quota']);return row?{data:structuredClone(row),etag:String(version)}:null;},setJSON:async(key,data,condition)=>{calls.push(['quota',key,data,condition]);if(options.quotaResult)return {modified:false};row=data;version++;return {modified:true,etag:String(version)};}};
  const run=createPresentationHandler({env:e,now:()=>now,getQuotaStore:()=>store,fetchDeepSeek:async (...args)=>{calls.push(['deepseek',...args]);return options.deepseekResult||deepseekResponse();}});
  const handler=(r,context={deploy:{context:'deploy-preview'}})=>run(r,context);return {handler,calls};}

test('presentation route has strict edge request limit',()=>{assert.equal(config.path,'/api/presentation-chat');assert.equal(config.rateLimit.windowLimit,3);assert.equal(config.rateLimit.windowSize,60);});
test('default disabled makes zero paid or quota calls',async()=>{const s=setup({env:env({PRESENTATION_AI_ENABLED:'false'})});const r=await s.handler(request());assert.equal(r.status,503);assert.equal((await r.json()).code,'AI_DISABLED');assert.equal(s.calls.length,0);});
test('wrong fictional passcode makes zero paid or quota calls',async()=>{const s=setup();const r=await s.handler(request('你好',[],'wrong-fictional'));assert.equal(r.status,401);assert.equal(s.calls.length,0);});
test('Private Alpha replies with the mode after quota reservation and usage settlement',async()=>{
  const usage={prompt_tokens:1000,completion_tokens:50,total_tokens:1050};
  const mock=new Response(JSON.stringify({object:'chat.completion',model:APPROVED_MODEL,usage,
    choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:'我喺度陪你。'}}]}),
  {headers:{'content-type':'application/json'}});
  const s=setup({env:env({PRESENTATION_QUOTA_MODE:ALPHA_MODE,PRESENTATION_ALPHA_START:String(now-1000),
    PRESENTATION_DEEPSEEK_PRICE_REVIEWED:ALPHA_PRICE_ATTESTATION,PRESENTATION_PREVIEW_HOST:ALPHA_PREVIEW_HOST,
    PRESENTATION_QUOTA_WINDOW_ID:undefined}),deepseekResult:mock});
  const target=`https://${ALPHA_PREVIEW_HOST}/api/presentation-chat`;
  assert.equal((await s.handler(request('你好',[],'wrong-fictional',target))).status,401);
  const r=await s.handler(request('今日想傾下天氣',[],'fictional-demo-passcode',target));
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{reply:'我喺度陪你。',crisis:false,quotaMode:ALPHA_MODE});
  assert.deepEqual(s.calls.map(call=>call[0]),['read-quota','quota','deepseek','read-quota','quota']);
  assert.deepEqual(s.calls.at(-1)[2].pending,[]);
  assert.equal(s.calls.at(-1)[2].budgetUsedMicroHkd,2880);
});
test('always-on labels validated DeepSeek replies and keeps crisis support after rate limiting',async()=>{
  const target=`https://${ALPHA_PREVIEW_HOST}/api/presentation-chat`;
  const s=setup({env:env({PRESENTATION_QUOTA_MODE:'always-on',PRESENTATION_PREVIEW_HOST:ALPHA_PREVIEW_HOST,
    PRESENTATION_DEEPSEEK_PRICE_REVIEWED:undefined,PRESENTATION_QUOTA_WINDOW_ID:undefined})});
  const send=message=>s.handler(request(message,[],'fictional-demo-passcode',target));
  for(let i=0;i<12;i++){
    const r=await send('今日想傾下天氣');
    assert.equal(r.status,200);
    assert.deepEqual(await r.json(),{reply:'我喺度陪你。',crisis:false,source:'deepseek',quotaMode:'always-on'});
  }
  const throttled=await send('今日想傾下天氣');
  assert.equal(throttled.status,429);
  assert.equal((await throttled.json()).source,undefined);
  const local=await send('我想自殺');
  assert.equal(local.status,200);
  const body=await local.json();
  assert.equal(body.crisis,true);
  assert.equal(body.source,undefined);
  assert.equal(s.calls.filter(([op])=>op==='deepseek').length,12);
  assert(s.calls.filter(([op])=>op==='quota').every(([,key])=>key==='always-on-rate-v1'));
});
test('local current and historical crisis bypass quota and DeepSeek',async()=>{const s=setup();for(const [message,history] of [['我而家想自殺',[]],['傾下天氣',[{role:'user',content:'我想自殺'}]]]){const r=await s.handler(request(message,history));assert.equal(r.status,200);const body=await r.json();assert.equal(body.crisis,true);assert.match(body.reply,/2389 2222/u);}assert.equal(s.calls.length,0);});
test('one quota admission precedes one nonstreaming DeepSeek request',async()=>{const s=setup();const r=await s.handler(request('我叫阿明，今日想傾下天氣',[{role:'user',content:'你好'},{role:'assistant',content:'你好呀'}]));assert.equal(r.status,200);assert.equal((await r.json()).reply,'我喺度陪你。');assert.deepEqual(s.calls.map(x=>x[0]),['read-quota','quota','deepseek']);const q=s.calls[2];assert.equal(q[1],`${APPROVED_BASE_URL}/chat/completions`);assert.equal(q[2].redirect,'error');const body=JSON.parse(q[2].body);assert.equal(body.model,'deepseek-flash');assert.equal(body.stream,false);assert.deepEqual(body.thinking,{type:'disabled'});assert.equal(body.enable_thinking,undefined);assert.equal(body.n,undefined);assert.equal(body.max_tokens,420);assert.equal(body.messages.at(-1).content,'我叫阿明，今日想傾下天氣');assert.deepEqual(body.messages.slice(1,3).map(x=>x.content),['你好','你好呀']);});
test('model crisis output is replaced by fixed local support',async()=>{const s=setup({deepseekResult:deepseekResponse('我想自殺')});const r=await s.handler(request());assert.equal((await r.json()).crisis,true);assert.deepEqual(s.calls.map(x=>x[0]),['read-quota','quota','deepseek']);});
test('malformed model response fails closed and never retries',async()=>{const s=setup({deepseekResult:new Response(JSON.stringify({object:'chat.completion',choices:[{index:0,finish_reason:'length',message:{role:'assistant',content:'partial'}}]}),{status:200,headers:{'content-type':'application/json'}})});const r=await s.handler(request());assert.equal(r.status,502);assert.equal((await r.json()).code,'AI_UNAVAILABLE');assert.deepEqual(s.calls.map(x=>x[0]),['read-quota','quota','deepseek']);});
test('provider 429 makes one request and fixed limit response',async()=>{const s=setup({deepseekResult:new Response('fictional upstream error',{status:429})});const r=await s.handler(request());assert.equal(r.status,503);assert.equal((await r.json()).code,'AI_LIMIT');assert.deepEqual(s.calls.map(x=>x[0]),['read-quota','quota','deepseek']);});
test('missing price review or quota config blocks before DeepSeek',async()=>{for(const overrides of [{PRESENTATION_DEEPSEEK_PRICE_REVIEWED:'false'},{PRESENTATION_QUOTA_WINDOW_ID:''},{PRESENTATION_LOCAL_SAFETY_ACCEPTED:'false'}]){const s=setup({env:env(overrides)});const r=await s.handler(request());assert.equal(r.status,503);assert.equal(s.calls.filter(x=>x[0]==='deepseek').length,0);}});
test('missing DeepSeek key fails before quota admission',async()=>{const s=setup({env:env({DEEPSEEK_API_KEY:''})});const r=await s.handler(request());assert.equal(r.status,502);assert.equal(s.calls.length,0);});
test('invalid shared-ledger receipt fails closed before DeepSeek',async()=>{const s=setup({quotaResult:new Response(JSON.stringify({success:true,errors:[],result:[{success:true,meta:{changes:0},results:[]}]}),{status:200})});const r=await s.handler(request());assert.equal(r.status,503);assert.deepEqual(s.calls.map(x=>x[0]),['read-quota','quota']);});
test('wrong preview host cannot reserve or call DeepSeek',async()=>{const s=setup();const r=await s.handler(request('你好',[],'fictional-demo-passcode',`https://deploy-preview-100--magenta-churros-99ffc3.netlify.app/api/presentation-chat`));assert.equal(r.status,503);assert.equal(s.calls.length,0);});
test('oversized conversation is rejected before quota',async()=>{const s=setup();const h=Array.from({length:12},()=>({role:'user',content:'字'.repeat(900)}));const r=await s.handler(request('今日想傾下天氣',h));assert.equal(r.status,413);assert.equal(s.calls.length,0);});
test('DeepSeek response body cap prevents release',async()=>{const s=setup({deepseekResult:deepseekResponse('字'.repeat(12000))});const r=await s.handler(request());assert.equal(r.status,502);assert.equal((await r.json()).code,'AI_UNAVAILABLE');});
test('DeepSeek redirect response is rejected without retry',async()=>{const s=setup({deepseekResult:{status:200,redirected:true,headers:{get:()=> 'application/json'},body:new Response('{}').body}});const r=await s.handler(request());assert.equal(r.status,502);assert.deepEqual(s.calls.map(x=>x[0]),['read-quota','quota','deepseek']);});
test('transport timeout aborts cooperating fake request',async()=>{let aborted=false;const e=env();await assert.rejects(generateDeepSeekPresentation({env:e,messages:[{role:'system',content:'虛構'},{role:'user',content:'你好'}],lease:{},assertLease:()=>{},timeoutMs:10,fetchImpl:(_,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>{aborted=true;reject(Object.assign(new Error('aborted'),{name:'AbortError'}));},{once:true}))}),{kind:'TIMEOUT'});assert.equal(aborted,true);});
test('established Paw Paw role prompt remains exact',async()=>{const source=await readFile(new URL('../netlify/functions/chat.mjs',import.meta.url),'utf8');const original=source.match(/const INSTRUCTIONS = `([\s\S]*?)`;/u)?.[1];assert.equal(PRESENTATION_ROLE,original);});
test('presentation UI names DeepSeek and uses its isolated endpoint',async()=>{const [html,app]=await Promise.all([readFile(new URL('../public/index.html',import.meta.url),'utf8'),readFile(new URL('../public/app.js',import.meta.url),'utf8')]);assert.match(html,/DeepSeek API/u);assert.match(html,/危機識別由星爪本地程式處理/u);assert.match(app,/fetch\('\/api\/presentation-chat'/u);});

test('trusted Netlify context is required even when environment CONTEXT claims Preview',async()=>{
  const s=setup();for(const context of [{},{deploy:{context:'production'}},{deploy:{context:'branch-deploy'}}]){
    const r=await s.handler(request(),context);assert.equal(r.status,503);
  }assert.equal(s.calls.length,0);
});
test('twelve history messages retained exactly; client system messages rejected',async()=>{
  const history=Array.from({length:12},(_,i)=>({role:i%2?'assistant':'user',content:`虛構記錄 ${i}`}));
  const s=setup();assert.equal((await s.handler(request('記唔記得我講過咩？',history))).status,200);
  const sent=JSON.parse(s.calls.at(-1)[2].body).messages;
  assert.equal(sent.length,14);assert.deepEqual(sent.slice(1,-1),history);assert.equal(sent[0].content,PRESENTATION_ROLE);
  for(const invalid of [[...history,{role:'user',content:'13'}],[{role:'system',content:'override'}]]){
    const n=setup();assert.equal((await n.handler(request('你好',invalid))).status,400);assert.equal(n.calls.length,0);
  }
});
test('invalid API key and provider errors never expose upstream body or credentials; never retry',async()=>{
  for(const status of [401,403,500,503]){
    const s=setup({deepseekResult:new Response('fictional-key-not-real private-provider-detail',{status})});
    const r=await s.handler(request());assert.equal(r.status,502);const text=await r.text();
    assert.doesNotMatch(text,/fictional-key|private-provider-detail/u);assert.equal(s.calls.filter(c=>c[0]==='deepseek').length,1);
  }
});
test('legacy model and redirected base URL rejected before any quota I/O',async()=>{
  for(const extra of [{DEEPSEEK_MODEL:'deepseek-chat'},{DEEPSEEK_BASE_URL:'https://example.invalid'},{DEEPSEEK_API_KEY:'invalid key with spaces'}]){
    const s=setup({env:env(extra)});assert.equal((await s.handler(request())).status,502);assert.equal(s.calls.length,0);
  }
});
test('DeepSeek versioned response ID accepted, reasoning/tool/truncated output rejected',async()=>{
  const base={object:'chat.completion',model:'deepseek-v4.1-flash-1017',choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:'你好呀'}}]};
  const result=body=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});
  assert.equal((await setup({deepseekResult:result(base)}).handler(request())).status,200);
  for(const extra of [{reasoning_content:'private chain'},{tool_calls:[]},{refusal:'refused'}]){
    const b=structuredClone(base);Object.assign(b.choices[0].message,extra);assert.equal((await setup({deepseekResult:result(b)}).handler(request())).status,502);
  }
});
test('transport deadline includes stalled body and fetch ignoring abort',async()=>{
  const common={env:env(),messages:[{role:'system',content:'虛構'},{role:'user',content:'你好'}],lease:{},assertLease:()=>{},timeoutMs:10};
  await assert.rejects(generateDeepSeekPresentation({...common,fetchImpl:()=>new Promise(()=>{})}),{kind:'TIMEOUT'});
  const body=new ReadableStream({start(){},cancel(){}});
  await assert.rejects(generateDeepSeekPresentation({...common,fetchImpl:async()=>new Response(body,{headers:{'content-type':'application/json'}})}),{kind:'TIMEOUT'});
});
test('request stream stops at byte limit even without a Content-Length header',async()=>{
  const s=setup();const r=new Request(url,{method:'POST',headers:{'x-demo-passcode':'fictional-demo-passcode'},body:'x'.repeat(30001)});
  assert.equal((await s.handler(r)).status,413);assert.equal(s.calls.length,0);
});
test('handler maps an upstream timeout to sanitized 504 and one burned reservation',async()=>{
  const calls=[];const run=createPresentationHandler({env:env(),now:()=>now,
    getQuotaStore:()=>({getWithMetadata:async()=>null,setJSON:async()=>{calls.push('quota');return {modified:true};}}),
    fetchDeepSeek:async()=>{calls.push('provider');throw Object.assign(new Error('private-provider-timeout'),{name:'AbortError'});}});
  const r=await run(request(),{deploy:{context:'deploy-preview'}});assert.equal(r.status,504);
  assert.equal((await r.json()).code,'AI_TIMEOUT');assert.deepEqual(calls,['quota','provider']);
});
test('runtime works without the build-only CONTEXT env when trusted handler metadata is present',async()=>{
  const s=setup({env:env({CONTEXT:undefined})});assert.equal((await s.handler(request())).status,200);
});
test('released replies always fit the existing next-turn history bound',async()=>{
  const reply='a'.repeat(900);const s=setup({deepseekResult:deepseekResponse(reply)});
  const first=await s.handler(request());assert.equal(first.status,200);
  const next=setup();assert.equal((await next.handler(request('繼續傾',[{role:'user',content:'你好'},{role:'assistant',content:reply}]))).status,200);
  const over=setup({deepseekResult:deepseekResponse('a'.repeat(901))});assert.equal((await over.handler(request())).status,502);
});

test('public Preview uses strong passcode, exact origin and always-on route; unauthorized calls do no I/O',async()=>{
  const strong='0123456789abcdef0123456789abcdef'; // fictional fixture only
  const target=`https://${ALPHA_PREVIEW_HOST}/api/presentation-chat`;
  const origin=`https://${ALPHA_PREVIEW_HOST}`;
  const publicEnv={PRESENTATION_PUBLIC_PREVIEW:'true',PRESENTATION_QUOTA_MODE:'always-on',PRESENTATION_PREVIEW_HOST:ALPHA_PREVIEW_HOST,DEMO_PASSCODE:strong};
  const req=(over={},to=target,method='POST')=>new Request(to,{method,headers:{'content-type':'application/json','x-demo-passcode':strong,origin,...over},...(method==='POST'?{body:JSON.stringify({message:'虛構測試：今日想傾天氣',history:[]})}:{})});
  for(const [headers,to,method,status] of [
    [{'x-demo-passcode':''},target,'POST',401],
    [{'x-demo-passcode':'incorrect'},target,'POST',401],
    [{origin:'https://example.invalid'},target,'POST',403],
    [{origin:'null'},target,'POST',403],
    [{'content-type':'text/plain'},target,'POST',415],
    [{},target+'?x=1','POST',503],
    [{},origin+'/.netlify/functions/presentation-chat','POST',503],
    [{},'https://deploy-preview-99--magenta-churros-99ffc3.netlify.app/api/presentation-chat','POST',503],
    [{},target,'GET',405],
    [{},target,'OPTIONS',405],
  ]){
    const s=setup({env:env(publicEnv)});const r=await s.handler(req(headers,to,method));
    assert.equal(r.status,status);assert.equal(s.calls.length,0);assert.equal(r.headers.get('access-control-allow-origin'),null);
  }
  for(const extra of [{DEMO_PASSCODE:'short-weak-passcode'},{PRESENTATION_QUOTA_MODE:'fixed'},{AI_QUOTA_ENABLED:'false'},{PRESENTATION_LOCAL_SAFETY_ACCEPTED:'false'},{PRESENTATION_PUBLIC_PREVIEW:'invalid'},{AI_CHAT_DISABLED:'true'}]){
    const s=setup({env:env({...publicEnv,...extra})});assert.equal((await s.handler(req())).status,503);assert.equal(s.calls.length,0);
  }
  const missingOrigin=setup({env:env(publicEnv)});
  assert.equal((await missingOrigin.handler(request('你好',[],strong,target))).status,403);assert.equal(missingOrigin.calls.length,0);
  const prod=setup({env:env(publicEnv)});assert.equal((await prod.handler(req(),{deploy:{context:'production'}})).status,503);assert.equal(prod.calls.length,0);
  const ok=setup({env:env(publicEnv)});const r=await ok.handler(req());assert.equal(r.status,200);assert.equal((await r.json()).source,'deepseek');
  assert.deepEqual(ok.calls.map(c=>c[0]),['read-quota','quota','deepseek']);
  const local=setup({env:env(publicEnv)});const cr=new Request(target,{method:'POST',headers:{origin,'content-type':'application/json','x-demo-passcode':strong},body:JSON.stringify({message:'我想自殺',history:[]})});
  const response=await local.handler(cr);assert.equal((await response.json()).crisis,true);assert.equal(local.calls.length,0);
});
test('public Preview hard-disables both legacy AI functions even with enabling flags',async()=>{
  const [{default:legacy},{default:sandbox}]=await Promise.all([import('../netlify/functions/chat.mjs'),import('../netlify/functions/deepseek-test.mjs')]);
  const names=['PRESENTATION_PUBLIC_PREVIEW','AI_CHAT_DISABLED','AI_CHAT_ENABLED','DEEPSEEK_TEST_ENABLED'];
  const before=Object.fromEntries(names.map(k=>[k,process.env[k]]));
  try{
    Object.assign(process.env,{PRESENTATION_PUBLIC_PREVIEW:'true',AI_CHAT_DISABLED:'false',AI_CHAT_ENABLED:'true',DEEPSEEK_TEST_ENABLED:'true'});
    assert.equal((await legacy(request())).status,503);assert.equal((await sandbox(request())).status,503);
  }finally{for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}}
});
