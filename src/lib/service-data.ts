export type ServiceRecord = {
  date: string; service: string; sourceService: string; region: string;
  requests: number; errors: number; p95_ms: number | null; cost_usd: number;
};
export type DataQuality = {
  rawCount: number; exactDuplicates: number;
  exactDuplicateKeys: {date:string;service:string}[];
  conflicts: {date:string;service:string;records:ServiceRecord[]}[];
  nullLatency: {date:string;service:string}[];
  negativeCosts: {date:string;service:string;cost:number}[];
  invalidErrorCounts: {date:string;service:string;errors:number;requests:number}[];
  missingServiceDays: {date:string;service:string}[];
};
export type LoadResult = {records:ServiceRecord[];rawCount:number;quality:DataQuality};
const keyFor=(date:string,service:string)=>`${date}| ${service}`;
function isRecord(v:unknown):v is Record<string,unknown>{return typeof v==='object'&&v!==null&&!Array.isArray(v)}
function isCalendarDate(v:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const d=new Date(`${v}T00:00:00.000Z`);
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
function canonical(v:Record<string,unknown>){return JSON.stringify(Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])))}
export function loadRecords(input:unknown):LoadResult{
  if(!Array.isArray(input))throw new Error('Service data must be an array');
  const raw=input.map((v,i):ServiceRecord=>{
    if(!isRecord(v))throw new Error(`Invalid record at row ${i+1}`);
    const {date,service,region,requests,errors,p95_ms,cost_usd}=v;
    if(typeof date!=='string'||!isCalendarDate(date)||typeof service!=='string'||!service.trim()||typeof region!=='string'||
      !Number.isFinite(requests)||!Number.isFinite(errors)||Number(requests)<0||Number(errors)<0||
      (p95_ms!==null&&(!Number.isFinite(p95_ms)||Number(p95_ms)<0))||!Number.isFinite(cost_usd))
      throw new Error(`Invalid service record at row ${i+1}`);
    return {date,service:service.trim().toLowerCase(),sourceService:service,region,requests:Number(requests),errors:Number(errors),p95_ms:p95_ms===null?null:Number(p95_ms),cost_usd:Number(cost_usd)};
  });
  const unique:ServiceRecord[]=[];const seen=new Set<string>();let exactDuplicates=0;const exactDuplicateKeys:{date:string;service:string}[]=[];
  for(const row of raw){const k=canonical(row);if(seen.has(k)){exactDuplicates++;exactDuplicateKeys.push({date:row.date,service:row.service})}else{seen.add(k);unique.push(row)}}
  const grouped=new Map<string,ServiceRecord[]>();
  for(const row of unique){const k=keyFor(row.date,row.service);grouped.set(k,[...(grouped.get(k)??[]),row])}
  const conflicts=[...grouped.entries()].filter(([,rows])=>rows.length>1).map(([k,records])=>{const [date,service]=k.split('| ');return {date,service,records}});
  const conflictKeys=new Set(conflicts.map(x=>keyFor(x.date,x.service)));
  const records=unique.filter(r=>!conflictKeys.has(keyFor(r.date,r.service))).sort((a,b)=>a.date.localeCompare(b.date)||a.service.localeCompare(b.service));
  const dates=[...new Set(raw.map(r=>r.date))].sort();const services=[...new Set(raw.map(r=>r.service))].sort();
  const observed=new Set(records.map(r=>keyFor(r.date,r.service)));
  const quality:DataQuality={
    rawCount:raw.length,exactDuplicates,exactDuplicateKeys,conflicts,
    nullLatency:records.filter(r=>r.p95_ms===null).map(({date,service})=>({date,service})),
    negativeCosts:records.filter(r=>r.cost_usd<0).map(({date,service,cost_usd})=>({date,service,cost:cost_usd})),
    invalidErrorCounts:records.filter(r=>r.errors>r.requests).map(({date,service,errors,requests})=>({date,service,errors,requests})),
    missingServiceDays:dates.flatMap(date=>services.filter(service=>!observed.has(keyFor(date,service))&&!conflictKeys.has(keyFor(date,service))).map(service=>({date,service}))),
  };
  return {records,rawCount:raw.length,quality};
}
export function analyzeRecords(records:ServiceRecord[]){
  const totalRequests=records.reduce((s,r)=>s+r.requests,0),totalErrors=records.reduce((s,r)=>s+r.errors,0);
  const validSpend=records.reduce((s,r)=>s+(r.cost_usd>=0?r.cost_usd:0),0);
  const latency=records.filter(r=>r.p95_ms!==null);
  const worst=latency.reduce<ServiceRecord|null>((a,b)=>!a||b.p95_ms!>a.p95_ms!?b:a,null);
  return {totalRequests,totalErrors,errorRate:totalRequests?totalErrors/totalRequests:0,validSpend,
    averageDailySpend:validSpend/new Set(records.map(r=>r.date)).size,
    worstLatency:worst?{service:worst.service,date:worst.date,value:worst.p95_ms!}:null};
}
export function windowStats(records:ServiceRecord[],service:string,from:string,to:string){
  const rows=records.filter(r=>r.service===service&&r.date>=from&&r.date<=to);
  const requests=rows.reduce((s,r)=>s+r.requests,0),errors=rows.reduce((s,r)=>s+r.errors,0);
  const lat=rows.flatMap(r=>r.p95_ms===null?[]:[r.p95_ms]).sort((a,b)=>a-b);
  const middle=Math.floor(lat.length/2);
  const medianDailyP95=lat.length?lat.length%2?lat[middle]:(lat[middle-1]+lat[middle])/2:null;
  return {requests,errors,errorRate:requests?errors/requests:0,meanDailyP95:lat.length?lat.reduce((a,b)=>a+b,0)/lat.length:null,
    medianDailyP95,latencyObservations:lat.length,observations:rows.length};
}
export function deriveComparisonWindows(records:ServiceRecord[],windowDays=7){
  if(records.length===0)return null;
  const latest=records.reduce((date,row)=>row.date>date?row.date:date,records[0].date);
  const shift=(date:string,days:number)=>{const d=new Date(`${date}T00:00:00.000Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
  return {baseline:{from:shift(latest,-2*windowDays+1),to:shift(latest,-windowDays)},current:{from:shift(latest,-windowDays+1),to:latest}};
}
export function compareWindows(records:ServiceRecord[],service:string,bf?:string,bt?:string,cf?:string,ct?:string){
  const windows=deriveComparisonWindows(records);
  const baselineFrom=bf??windows?.baseline.from??'',baselineTo=bt??windows?.baseline.to??'';
  const currentFrom=cf??windows?.current.from??'',currentTo=ct??windows?.current.to??'';
  return {baseline:windowStats(records,service,baselineFrom,baselineTo),comparison:windowStats(records,service,currentFrom,currentTo)};
}
export function compareSearchWindows(records:ServiceRecord[]){return compareWindows(records,'search')}
const MIN_WINDOW_OBSERVATIONS=5;
const MIN_LATENCY_OBSERVATIONS=4;
export type AttentionRules={minErrorRate:number;errorRateMultiplier:number;minLatencyIncrease:number;minLatencyCoverage:number};
export const DEFAULT_ATTENTION_RULES:AttentionRules={minErrorRate:.01,errorRateMultiplier:2,minLatencyIncrease:.5,minLatencyCoverage:.7};
export function detectAttentionServices(records:ServiceRecord[],rules=DEFAULT_ATTENTION_RULES,windows=deriveComparisonWindows(records)){
  const services=[...new Set(records.map(r=>r.service))];
  const comparisons=services.map(service=>{
    const {baseline,comparison:current}=windows
      ? compareWindows(records,service,windows.baseline.from,windows.baseline.to,windows.current.from,windows.current.to)
      : compareWindows(records,service);
    const enough=baseline.observations>=MIN_WINDOW_OBSERVATIONS&&current.observations>=MIN_WINDOW_OBSERVATIONS&&baseline.latencyObservations>=MIN_LATENCY_OBSERVATIONS&&current.latencyObservations>=MIN_LATENCY_OBSERVATIONS;
    if(!enough)return {service,baseline,current,score:null as number|null,errorTrigger:false,latencyTrigger:false,status:'unknown' as const};
    const errorTrigger=current.errorRate>=baseline.errorRate*rules.errorRateMultiplier&&current.errorRate>rules.minErrorRate;
    const latencyTrigger=baseline.medianDailyP95!==null&&current.medianDailyP95!==null&&current.medianDailyP95>=baseline.medianDailyP95*(1+rules.minLatencyIncrease);
    const score=baseline.medianDailyP95&&current.medianDailyP95?Math.sqrt((current.errorRate/Math.max(baseline.errorRate,.000001))*(current.medianDailyP95/baseline.medianDailyP95)):null;
    return {service,baseline,current,score,errorTrigger,latencyTrigger,status:errorTrigger&&latencyTrigger?'high' as const:errorTrigger||latencyTrigger?'watch' as const:'none' as const};
  });
  const flagged=comparisons.filter(x=>x.status==='high'||x.status==='watch').sort((a,b)=>(b.score??0)-(a.score??0));
  const expectedObservations=new Set(records.map(r=>r.date)).size;
  const latencyRank=services.map(service=>{
    const values=records.filter(r=>r.service===service&&r.p95_ms!==null).map(r=>r.p95_ms!).sort((a,b)=>a-b);
    const middle=Math.floor(values.length/2);
    return {service,mean:values.length?values.reduce((a,b)=>a+b,0)/values.length:null,median:values.length?values.length%2?values[middle]:(values[middle-1]+values[middle])/2:null,observations:values.length,expectedObservations,coverage:expectedObservations?values.length/expectedObservations:0};
  }).filter(x=>x.mean!==null&&x.coverage>=rules.minLatencyCoverage).sort((a,b)=>(b.median??0)-(a.median??0));
  const primary=flagged[0]??null;
  return {comparisons,primaryDeterioration:primary?{...primary,comparison:{baseline:primary.baseline,comparison:primary.current}}:null,
    persistentLatency:latencyRank.find(x=>x.service!==primary?.service)??null};
}
export type RecordFilter={service?:string;from?:string;to?:string};
export function filterRecords(records:ServiceRecord[],filter:RecordFilter){
  return records.filter(r=>(!filter.service||filter.service==='all'||r.service===filter.service)&&(!filter.from||r.date>=filter.from)&&(!filter.to||r.date<=filter.to));
}
export function completeDailySeries(records:ServiceRecord[],services:string[],from:string,to:string,metric:'errorRate'|'p95_ms'){
  const byKey=new Map(records.map(r=>[keyFor(r.date,r.service),r]));const days:string[]=[];
  const cursor=new Date(`${from}T00:00:00.000Z`),end=new Date(`${to}T00:00:00.000Z`);
  while(cursor<=end){days.push(cursor.toISOString().slice(0,10));cursor.setUTCDate(cursor.getUTCDate()+1)}
  return days.map(date=>{const point:Record<string,string|number|null>={date};services.forEach(service=>{
    const row=byKey.get(keyFor(date,service));point[service]=!row?null:metric==='errorRate'?(row.requests>0?row.errors/row.requests:null):row.p95_ms;
  });return point});
}
export type SpendCoverage={reportedSpend:number;averageReportedDailySpend:number|null;validCostRows:number;expectedCostRows:number;coverage:number};
export function spendStats(records:ServiceRecord[],expectedServiceDays:number):SpendCoverage{
  const valid=records.filter(r=>r.cost_usd>=0),days=new Set(valid.map(r=>r.date));
  const reportedSpend=valid.reduce((s,r)=>s+r.cost_usd,0);
  return {reportedSpend,averageReportedDailySpend:days.size?reportedSpend/days.size:null,validCostRows:valid.length,expectedCostRows:expectedServiceDays,coverage:expectedServiceDays?valid.length/expectedServiceDays:0};
}
