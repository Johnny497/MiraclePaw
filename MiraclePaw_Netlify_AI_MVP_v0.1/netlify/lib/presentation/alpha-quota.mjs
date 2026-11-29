import {MAX_OUTPUT_TOKENS} from './deepseek-transport.mjs';

export const ALPHA_MODE='private-alpha';
export const ALPHA_PRICE_ATTESTATION='deepseek-flash-20261129-alpha-v1';
export const ALPHA_TRIAL_MS=7*24*60*60*1000;
export const ALPHA_DAILY_CAP=100;
export const ALPHA_TRIAL_CAP=700;
export const ALPHA_BUDGET_MICRO_HKD=50_000_000;
export const ALPHA_LEDGER_KEY='private-alpha-v1';
export const ALPHA_PREVIEW_HOST='deploy-preview-18--magenta-churros-99ffc3.netlify.app';

const POLICY='deepseek-private-alpha-v1';
const HONG_KONG_OFFSET_MS=8*60*60*1000;
const MAX_INPUT_TOKENS=1_048_576; // Round the advertised 1M context upward to 2^20.
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const DAY=/^\d{4}-\d{2}-\d{2}$/u;

// Peak uncached input $0.30/M and output $1.20/M, at HK$8/USD.
// Round upward to one millionth of a Hong Kong dollar.
const peakCost=(input,output)=>Math.ceil((24*input+96*output)/10);
export const ALPHA_HOLD_MICRO_HKD=peakCost(MAX_INPUT_TOKENS,MAX_OUTPUT_TOKENS);

export function alphaUsageCost(usage){
  const input=usage?.prompt_tokens,output=usage?.completion_tokens;
  if(!Number.isSafeInteger(input) || input<1 || input>MAX_INPUT_TOKENS ||
    !Number.isSafeInteger(output) || output<0 || output>MAX_OUTPUT_TOKENS ||
    usage.total_tokens!==input+output)return null;
  return peakCost(input,output);
}

export function alphaDay(time){
  return new Date(time+HONG_KONG_OFFSET_MS).toISOString().slice(0,10);
}

function validRecord(row){
  return row?.policy===POLICY &&
    Number.isSafeInteger(row.trialStart) && row.trialStart>0 &&
    Number.isSafeInteger(row.trialAdmissions) && row.trialAdmissions>=1 && row.trialAdmissions<=ALPHA_TRIAL_CAP &&
    typeof row.day==='string' && DAY.test(row.day) &&
    Number.isSafeInteger(row.dailyAdmissions) && row.dailyAdmissions>=1 && row.dailyAdmissions<=ALPHA_DAILY_CAP &&
    Number.isSafeInteger(row.budgetUsedMicroHkd) && row.budgetUsedMicroHkd<=ALPHA_BUDGET_MICRO_HKD &&
    Array.isArray(row.pending) && row.pending.length<=Math.floor(ALPHA_BUDGET_MICRO_HKD/ALPHA_HOLD_MICRO_HKD) &&
    row.pending.every(id=>typeof id==='string' && UUID.test(id)) && new Set(row.pending).size===row.pending.length &&
    row.budgetUsedMicroHkd>=row.pending.length*ALPHA_HOLD_MICRO_HKD;
}

export function reserveAlpha(previous,{start,day,reservationId}){
  if(previous!==null && (!validRecord(previous) || previous.day>day ||
    (previous.trialStart!==start && start<previous.trialStart+ALPHA_TRIAL_MS)))return null;

  const sameMonth=previous?.day.slice(0,7)===day.slice(0,7);
  const trialAdmissions=(previous?.trialStart===start?previous.trialAdmissions:0)+1;
  const dailyAdmissions=(previous?.day===day?previous.dailyAdmissions:0)+1;
  const budgetUsedMicroHkd=(sameMonth?previous.budgetUsedMicroHkd:0)+ALPHA_HOLD_MICRO_HKD;
  const pending=sameMonth?previous.pending:[];
  if(trialAdmissions>ALPHA_TRIAL_CAP || dailyAdmissions>ALPHA_DAILY_CAP ||
    budgetUsedMicroHkd>ALPHA_BUDGET_MICRO_HKD || pending.includes(reservationId))return null;

  return {policy:POLICY,trialStart:start,trialAdmissions,day,dailyAdmissions,budgetUsedMicroHkd,
    pending:[...pending,reservationId]};
}

export function settleAlpha(previous,{day,reservationId},cost){
  if(!validRecord(previous) || previous.day.slice(0,7)!==day.slice(0,7) ||
    !previous.pending.includes(reservationId))return null;
  return {...previous,budgetUsedMicroHkd:previous.budgetUsedMicroHkd-ALPHA_HOLD_MICRO_HKD+cost,
    pending:previous.pending.filter(id=>id!==reservationId)};
}
