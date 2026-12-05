import { describe, expect, it } from 'vitest';
import {
  analyzeRecords, compareSearchWindows, completeDailySeries, detectAttentionServices,
  filterRecords, loadRecords, spendStats,
} from './service-data';
import source from '../../service-usage.json';

describe('service data integrity', () => {
  it('removes exact duplicates and quarantines conflicts without treating them as missing', () => {
    const result = loadRecords(source);
    expect(result.rawCount).toBe(241);
    expect(result.records).toHaveLength(238);
    expect(result.quality.exactDuplicates).toBe(1);
    expect(result.quality.conflicts).toHaveLength(1);
    expect(result.quality.conflicts[0].records).toHaveLength(2);
    expect(result.quality.missingServiceDays).toContainEqual({ date: '2026-10-19', service: 'web-gateway' });
    expect(result.quality.missingServiceDays).not.toContainEqual({ date: '2026-10-19', service: 'payments-api' });
  });
  it('preserves traffic with null latency and excludes negative costs only from spend', () => {
    const result = loadRecords(source);
    const media = result.records.find((row) => row.date === '2026-10-05' && row.service === 'media-resize');
    const search = result.records.find((row) => row.date === '2026-10-09' && row.service === 'search');
    expect(media?.requests).toBe(56975);
    expect(media?.p95_ms).toBeNull();
    expect(search?.requests).toBe(273809);
    expect(search?.cost_usd).toBe(-130.28);
    expect(analyzeRecords(result.records).validSpend).toBeCloseTo(16616.27, 2);
  });
  it('sorts records and computes request-weighted rates', () => {
    const result = loadRecords(source);
    expect(result.records.every((row, i, rows) => i === 0 || rows[i - 1].date <= row.date)).toBe(true);
    const summary = analyzeRecords(result.records);
    expect(summary.totalRequests).toBe(44133921);
    expect(summary.totalErrors).toBe(167073);
    expect(summary.errorRate).toBeCloseTo(0.003785591586, 10);
  });
  it('validates real calendar dates and flags errors greater than requests', () => {
    const bad = [{ date: '2026-02-31', service: 'x', region: 'r', requests: 1, errors: 0, p95_ms: 1, cost_usd: 1 }];
    expect(() => loadRecords(bad)).toThrow(/Invalid service record/);
    const unusual = [{ date: '2026-10-01', service: 'x', region: 'r', requests: 1, errors: 2, p95_ms: 1, cost_usd: 1 }];
    expect(loadRecords(unusual).quality.invalidErrorCounts).toHaveLength(1);
  });
  it('creates explicit null points for missing service-days and null latency', () => {
    const result = loadRecords(source);
    const series = completeDailySeries(result.records, ['web-gateway', 'media-resize'], '2026-10-04', '2026-10-06', 'p95_ms');
    expect(series).toEqual([
      { date: '2026-10-04', 'web-gateway': 44, 'media-resize': 379 },
      { date: '2026-10-05', 'web-gateway': 42, 'media-resize': null },
      { date: '2026-10-06', 'web-gateway': 42, 'media-resize': 436 },
    ]);
    const missing = completeDailySeries(result.records, ['web-gateway'], '2026-10-19', '2026-10-20', 'p95_ms');
    expect(missing[0]['web-gateway']).toBeNull();
  });
  it('detects Search and Reports with coverage-aware threshold rules', () => {
    const result = detectAttentionServices(loadRecords(source).records);
    expect(result.primaryDeterioration?.service).toBe('search');
    expect(result.persistentLatency?.service).toBe('reports');
    expect(result.comparisons.find((x) => x.service === 'search')?.status).toBe('high');
  });
  it('does not force an alert when every service is stable', () => {
    const result = loadRecords(source);
    const stable = result.records.map((row) => ({ ...row, errors: 1, p95_ms: 100 }));
    expect(detectAttentionServices(stable).primaryDeterioration).toBeNull();
  });
  it('returns unknown for insufficient observations', () => {
    const result = loadRecords(source);
    const sparse = result.records.filter((row) => row.service !== 'search');
    const attention = detectAttentionServices(sparse);
    expect(attention.comparisons.every((row) => row.status === 'unknown')).toBe(true);
  });
  it('provides valid spend coverage rather than implying complete cost data', () => {
    const result = loadRecords(source);
    const stats = spendStats(result.records, 8 * 30);
    expect(stats.validCostRows).toBe(237);
    expect(stats.expectedCostRows).toBe(240);
    expect(stats.coverage).toBeCloseTo(237 / 240, 8);
  });
  it('filters by service and inclusive dates', () => {
    const rows = filterRecords(loadRecords(source).records, { service: 'search', from: '2026-10-24', to: '2026-10-30' });
    expect(rows).toHaveLength(7);
  });
});
