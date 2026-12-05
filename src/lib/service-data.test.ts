import { describe, expect, it } from 'vitest';
import { analyzeRecords, compareSearchWindows, completeDailySeries, deriveComparisonWindows, detectAttentionServices, filterRecords, loadRecords, spendStats, windowStats } from './service-data';
import source from '../../service-usage.json';

describe('service data integrity and operational rules', () => {
  it('removes exact duplicates and quarantines conflict keys without calling them missing', () => {
    const x=loadRecords(source);
    expect(x.rawCount).toBe(241); expect(x.records).toHaveLength(238);
    expect(x.quality.exactDuplicates).toBe(1); expect(x.quality.conflicts).toHaveLength(1);
    expect(x.records.filter(row=>row.service==='payments-api')).toHaveLength(29);
    expect(x.quality.conflicts[0].records).toHaveLength(2);
    expect(x.quality.missingServiceDays).toContainEqual({date:'2026-10-19',service:'web-gateway'});
    expect(x.quality.missingServiceDays).not.toContainEqual({date:'2026-10-19',service:'payments-api'});
  });
  it('preserves traffic with null latency and excludes negative costs only from spend',()=>{
    const x=loadRecords(source);
    expect(x.records.find(r=>r.date==='2026-10-05'&&r.service==='media-resize')?.requests).toBe(56975);
    expect(x.records.find(r=>r.date==='2026-10-05'&&r.service==='media-resize')?.p95_ms).toBeNull();
    expect(analyzeRecords(x.records).validSpend).toBeCloseTo(16616.27,2);
  });
  it('uses weighted error rates and sorts rows chronologically',()=>{
    const x=loadRecords(source);expect(x.records.every((r,i,a)=>i===0||a[i-1].date<=r.date)).toBe(true);
    const s=analyzeRecords(x.records);expect(s.totalRequests).toBe(44133921);expect(s.totalErrors).toBe(167073);
    expect(s.errorRate).toBeCloseTo(.003785591586,10);
  });
  it('validates real calendar dates and flags errors greater than requests',()=>{
    expect(()=>loadRecords([{date:'2026-02-31',service:'x',region:'r',requests:1,errors:0,p95_ms:1,cost_usd:1}])).toThrow();
    const x=loadRecords([{date:'2026-10-01',service:'x',region:'r',requests:1,errors:2,p95_ms:1,cost_usd:1}]);
    expect(x.quality.invalidErrorCounts).toHaveLength(1);
  });
  it('creates full daily chart axis with explicit nulls for missing and null latency points',()=>{
    const x=loadRecords(source);
    const rows=completeDailySeries(x.records,['web-gateway','media-resize'],'2026-10-04','2026-10-06','p95_ms');
    expect(rows).toEqual([
      {date:'2026-10-04','web-gateway':44,'media-resize':379},
      {date:'2026-10-05','web-gateway':42,'media-resize':null},
      {date:'2026-10-06','web-gateway':42,'media-resize':436},
    ]);
    expect(completeDailySeries(x.records,['web-gateway'],'2026-10-19','2026-10-20','p95_ms')[0]['web-gateway']).toBeNull();
  });
  it('detects Search and Reports with coverage-aware rules',()=>{
    const x=detectAttentionServices(loadRecords(source).records);
    expect(x.primaryDeterioration?.service).toBe('search');expect(x.persistentLatency?.service).toBe('reports');
    expect(x.comparisons.find(v=>v.service==='search')?.status).toBe('high');
    expect(x.primaryDeterioration?.baseline.medianDailyP95).toBe(264);
    expect(x.primaryDeterioration?.current.medianDailyP95).toBe(1102);
  });
  it('uses the midpoint of the two middle daily p95 observations for an even sample',()=>{
    const rows=[10,20,40,50].map((p95_ms,i)=>({date:`2026-10-0${i+1}`,service:'x',sourceService:'x',region:'r',requests:100,errors:1,p95_ms,cost_usd:1}));
    expect(windowStats(rows,'x','2026-10-01','2026-10-04').medianDailyP95).toBe(30);
  });
  it('returns null latency median when every daily p95 observation is unavailable',()=>{
    const rows=[null,null].map((p95_ms,i)=>({date:`2026-10-0${i+1}`,service:'x',sourceService:'x',region:'r',requests:100,errors:1,p95_ms,cost_usd:1}));
    expect(windowStats(rows,'x','2026-10-01','2026-10-02').medianDailyP95).toBeNull();
    expect(windowStats(rows,'x','2026-10-01','2026-10-02').latencyObservations).toBe(0);
  });
  it('does not force an alert for stable services',()=>{
    const rows=loadRecords(source).records.map(r=>({...r,errors:1,p95_ms:100}));
    expect(detectAttentionServices(rows).primaryDeterioration).toBeNull();
  });
  it('marks insufficient windows unknown',()=>{
    const rows=loadRecords(source).records.filter(r=>r.date<'2026-10-10');
    expect(detectAttentionServices(rows).comparisons.every(v=>v.status==='unknown')).toBe(true);
  });
  it('allows service-filtered insight scoring to identify a non-Search service',()=>{
    const searchless=loadRecords(source).records.filter(row=>row.service==='reports').map(row=>row.date>='2026-10-24'?{...row,errors:Math.max(row.errors,300),p95_ms:(row.p95_ms??900)*2}:row);
    const result=detectAttentionServices(searchless);
    expect(result.primaryDeterioration?.service).toBe('reports');
    expect(result.primaryDeterioration?.comparison.baseline.observations).toBeGreaterThan(0);
  });
  it('reports spend observation coverage',()=>{
    const x=loadRecords(source),s=spendStats(x.records,240);
    expect(s.validCostRows).toBe(237);expect(s.expectedCostRows).toBe(240);expect(s.coverage).toBeCloseTo(237/240,8);
    const search=spendStats(x.records.filter(row=>row.service==='search'),30);
    expect(search.validCostRows).toBe(29);expect(search.coverage).toBeCloseTo(29/30,8);
  });
  it('filters by service and inclusive date boundaries',()=>{
    const rows=filterRecords(loadRecords(source).records,{service:'search',from:'2026-10-24',to:'2026-10-30'});
    expect(rows).toHaveLength(7);
  });
  it('derives the last two complete seven-day comparison windows from available data',()=>{
    const rows=loadRecords(source).records;
    expect(deriveComparisonWindows(rows)).toEqual({
      baseline:{from:'2026-10-17',to:'2026-10-23'},
      current:{from:'2026-10-24',to:'2026-10-30'},
    });
    const future=Array.from({length:16},(_,i)=>({...rows[0],date:`2026-11-${String(i+1).padStart(2,'0')}`}));
    expect(deriveComparisonWindows(future)).toEqual({
      baseline:{from:'2026-11-03',to:'2026-11-09'},
      current:{from:'2026-11-10',to:'2026-11-16'},
    });
  });
  it('keeps a service comparison anchored to fleet windows when its latest record is missing',()=>{
    const rows=loadRecords(source).records;
    const result=detectAttentionServices(rows.filter(r=>r.service==='search'&&r.date<'2026-10-30'),undefined,deriveComparisonWindows(rows));
    expect(result.primaryDeterioration?.service).toBe('search');
    expect(result.primaryDeterioration?.baseline.observations).toBe(7);
    expect(result.primaryDeterioration?.current.observations).toBe(6);
  });
});
