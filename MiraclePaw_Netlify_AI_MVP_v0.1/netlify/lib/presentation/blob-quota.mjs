import {randomUUID} from 'node:crypto';
import {getStore as netlifyGetStore} from '@netlify/blobs';
import {ALPHA_MODE,ALPHA_PRICE_ATTESTATION,ALPHA_TRIAL_MS,ALPHA_LEDGER_KEY,ALPHA_PREVIEW_HOST,
  alphaDay,alphaUsageCost,reserveAlpha,settleAlpha} from './alpha-quota.mjs';

// Site-wide, strongly consistent ledgers shared across cold starts and redeploys.
export const QUOTA_STORE='miraclepaw-deepseek-demo-quota-v1';
export const PRESENTATION_PRICE_ATTESTATION='deepseek-flash-20261128';
export const ALWAYS_ON_MODE='always-on';
export const ALWAYS_ON_RATE_KEY='always-on-rate-v1';
export const ALWAYS_ON_RATE_LIMIT=12;
const RATE_WINDOW_MS=60000;
const FIXED_POLICY='deepseek-presentation-v1';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const PREVIEW=/^deploy-preview-[1-9][0-9]*--magenta-churros-99ffc3\.netlify\.app$/u;

export class PresentationQuotaDenied extends Error {
  constructor(reason){super('presentation_quota_denied');this.name='PresentationQuotaDenied';this.reason=reason;}
}
const deny=reason=>{throw new PresentationQuotaDenied(reason);};
const integer=value=>typeof value==='string' && /^[0-9]+$/u.test(value) && Number.isSafeInteger(Number(value))?Number(value):NaN;
function enabled(env){
  return env?.CONTEXT==='deploy-preview' && env.PRESENTATION_AI_ENABLED==='true' && env.AI_CHAT_DISABLED==='false';
}

function fixedSettings(env){
  const windowId=env.PRESENTATION_QUOTA_WINDOW_ID;
  const start=integer(env.PRESENTATION_QUOTA_START),end=integer(env.PRESENTATION_QUOTA_END),max=integer(env.PRESENTATION_QUOTA_MAX_REQUESTS);
  if(env.PRESENTATION_DEEPSEEK_PRICE_REVIEWED!==PRESENTATION_PRICE_ATTESTATION || !UUID.test(windowId||'') ||
    !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || !Number.isSafeInteger(max) ||
    max<1 || max>20 || end<=start || end-start>1800000)deny();
  return {mode:'fixed',key:windowId,start,end,record:{policy:FIXED_POLICY,windowId,start,end,max}};
}

function alphaSettings(env){
  const start=integer(env.PRESENTATION_ALPHA_START),end=start+ALPHA_TRIAL_MS;
  if(env.PRESENTATION_PREVIEW_HOST!==ALPHA_PREVIEW_HOST || env.PRESENTATION_DEEPSEEK_PRICE_REVIEWED!==ALPHA_PRICE_ATTESTATION ||
    !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start<1)deny();
  return {mode:ALPHA_MODE,key:ALPHA_LEDGER_KEY,start,end};
}

function reserveFixed(record,previous){
  const count=previous?.admissions??0;
  if(previous!==null && (Object.keys(record).some(k=>previous[k]!==record[k]) ||
    !Number.isSafeInteger(count) || count<1 || count>=record.max || previous.reservedHkdCents!==count*100))deny();
  return {...record,admissions:count+1,reservedHkdCents:(count+1)*100};
}

function reserveAlwaysOn(previous,time){
  if(!Number.isSafeInteger(time))deny();
  const timestamps=previous===null?[]:previous.timestamps;
  if(!Array.isArray(timestamps) || timestamps.length>ALWAYS_ON_RATE_LIMIT ||
    timestamps.some(stamp=>!Number.isSafeInteger(stamp) || stamp<0 || stamp>time))deny();
  const recent=timestamps.filter(stamp=>stamp>time-RATE_WINDOW_MS);
  if(recent.length>=ALWAYS_ON_RATE_LIMIT)deny('RATE_LIMIT');
  return {timestamps:[...recent,time]};
}

async function withStore(getStore,operation){
  const store=getStore({name:QUOTA_STORE,consistency:'strong'});
  let timer;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new PresentationQuotaDenied()),4000);});
  try{
    return await operation(store,promise=>Promise.race([promise,deadline]));
  }finally{clearTimeout(timer);}
}

function readCondition(saved){
  if(saved===null)return {onlyIfNew:true};
  if(typeof saved?.etag!=='string' || !saved.etag || !saved.data)deny();
  return {onlyIfMatch:saved.etag};
}

export function createPresentationQuota({env=process.env,getStore=netlifyGetStore,now=()=>Date.now()}={}){
  function isAllowedRequest(requestUrl){
    try{const u=new URL(requestUrl);return enabled(env) && PREVIEW.test(env.PRESENTATION_PREVIEW_HOST||'') &&
      u.protocol==='https:' && u.hostname===env.PRESENTATION_PREVIEW_HOST && !u.port && !u.username && !u.password &&
      u.pathname==='/api/presentation-chat' && !u.search && !u.hash;}catch{return false;}
  }

  function settings(time){
    if(!enabled(env) || env.AI_QUOTA_ENABLED!=='true' || env.PRESENTATION_LOCAL_SAFETY_ACCEPTED!=='true' ||
      !Number.isSafeInteger(time))deny();
    const mode=env.PRESENTATION_QUOTA_MODE??'fixed';
    if(mode===ALWAYS_ON_MODE){
      if(env.PRESENTATION_PREVIEW_HOST!==ALPHA_PREVIEW_HOST)deny();
      return {mode,key:ALWAYS_ON_RATE_KEY};
    }
    if(mode!=='fixed' && mode!==ALPHA_MODE)deny();
    const cfg=mode===ALPHA_MODE?alphaSettings(env):fixedSettings(env);
    if(cfg.start>time || time>=cfg.end || (mode==='fixed' && time+20000>=cfg.end))deny();
    return cfg;
  }

  function assertActive(lease,timeoutMs){
    const time=now(),cfg=settings(time);
    if(lease?.route!=='presentation' || lease.host!==env.PRESENTATION_PREVIEW_HOST ||
      lease.mode!==cfg.mode || lease.windowId!==cfg.key || lease.expiresAt!==cfg.end ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs<0 || timeoutMs>18000)deny();
    if(cfg.mode===ALWAYS_ON_MODE)return;
    if(time+timeoutMs+1000>=cfg.end || (cfg.mode===ALPHA_MODE && timeoutMs>0 && lease.day!==alphaDay(time)))deny();
  }

  async function reserve(requestUrl){
    try{
      if(!isAllowedRequest(requestUrl))deny();
      const time=now(),cfg=settings(time);
      const lease=Object.freeze({route:'presentation',host:env.PRESENTATION_PREVIEW_HOST,mode:cfg.mode,
        windowId:cfg.key,expiresAt:cfg.end,
        ...(cfg.mode===ALPHA_MODE?{day:alphaDay(time),reservationId:randomUUID()}:{})});
      assertActive(lease,18000);
      return await withStore(getStore,async(store,bounded)=>{
        const attempts=cfg.mode===ALWAYS_ON_MODE?3:1;
        for(let attempt=0;attempt<attempts;attempt++){
          const saved=await bounded(store.getWithMetadata(cfg.key,{type:'json',consistency:'strong'}));
          const condition=readCondition(saved);
          assertActive(lease,18000);
          const prior=saved?.data??null;
          let next;
          if(cfg.mode===ALWAYS_ON_MODE)next=reserveAlwaysOn(prior,now());
          else if(cfg.mode===ALPHA_MODE)next=reserveAlpha(prior,{start:cfg.start,day:lease.day,reservationId:lease.reservationId});
          else next=reserveFixed(cfg.record,prior);
          if(next===null)deny();

          // Admit only after a confirmed write. Retry an explicit CAS conflict, never an uncertain write.
          const result=await bounded(store.setJSON(cfg.key,next,condition));
          if(result?.modified===false)continue;
          if(result?.modified!==true)deny();
          assertActive(lease,18000);
          return lease;
        }
        deny();
      });
    }catch(error){
      if(error instanceof PresentationQuotaDenied)throw error;
      deny();
    }
  }

  async function settle(lease,usage){
    if(lease?.mode!==ALPHA_MODE)return;
    const cost=alphaUsageCost(usage);
    if(cost===null)return;
    try{
      await withStore(getStore,async(store,bounded)=>{
        // The pending ID makes settlement idempotent.
        for(let attempt=0;attempt<4;attempt++){
          const saved=await bounded(store.getWithMetadata(ALPHA_LEDGER_KEY,{type:'json',consistency:'strong'}));
          if(saved===null)return;
          const condition=readCondition(saved);
          const next=settleAlpha(saved.data,lease,cost);
          if(next===null)return;
          const result=await bounded(store.setJSON(ALPHA_LEDGER_KEY,next,condition));
          if(result?.modified!==false)return;
        }
      });
    }catch{
      // A missing or ambiguous receipt retains its full hold and cannot increase available budget.
    }
  }

  return Object.freeze({isAllowedRequest,reserve,assertActive,settle});
}
