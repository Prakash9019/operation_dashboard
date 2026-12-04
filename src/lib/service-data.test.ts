import { describe, expect, it } from 'vitest';
import { analyzeRecords, compareSearchWindows, detectAttentionServices, filterRecords, loadRecords } from './service-data';
import source from '../../service-usage.json';

describe('service data integrity', () => {
  it('removes the exact duplicate while quarantining both conflicting normalized keys', () => {
    const result = loadRecords(source);
    expect(result.rawCount).toBe(241);
    expect(result.records).toHaveLength(238);
    expect(result.quality.exactDuplicates).toBe(1);
    expect(result.quality.exactDuplicateKeys).toContainEqual({ date: '2026-10-12', service: 'payments-api' });
    expect(result.quality.conflicts).toHaveLength(1);
    expect(result.quality.conflicts[0].records).toHaveLength(2);
    expect(result.records.some((row) => row.date === '2026-10-19' && row.service === 'payments-api')).toBe(false);
  });

  it('preserves traffic while excluding null latency and negative cost from their own calculations', () => {
    const result = loadRecords(source);
    const media = result.records.find((row) => row.date === '2026-10-05' && row.service === 'media-resize');
    const search = result.records.find((row) => row.date === '2026-10-09' && row.service === 'search');
    expect(media?.requests).toBe(56_975);
    expect(media?.p95_ms).toBeNull();
    expect(search?.requests).toBe(273_809);
    expect(search?.cost_usd).toBe(-130.28);
    expect(analyzeRecords(result.records).validSpend).toBeCloseTo(16_616.27, 2);
    expect(analyzeRecords(result.records).averageDailySpend).toBeCloseTo(553.8757, 3);
  });

  it('uses request-weighted error rates and sorts records chronologically', () => {
    const result = loadRecords(source);
    expect(result.records.every((row, i, rows) => i === 0 || rows[i - 1].date <= row.date)).toBe(true);
    const summary = analyzeRecords(result.records);
    expect(summary.totalRequests).toBe(44_133_921);
    expect(summary.totalErrors).toBe(167_073);
    expect(summary.errorRate).toBeCloseTo(0.003785591586, 10);
  });

  it('reports the absent Web Gateway day without manufacturing a zero row', () => {
    const result = loadRecords(source);
    expect(result.quality.missingServiceDays).toContainEqual({ date: '2026-10-19', service: 'web-gateway' });
    expect(result.records.some((row) => row.date === '2026-10-19' && row.service === 'web-gateway')).toBe(false);
  });

  it('identifies Search deterioration from the specified adjacent windows', () => {
    const result = compareSearchWindows(loadRecords(source).records);
    expect(result).toMatchObject({
      baseline: { errorRate: expect.closeTo(0.008405125, 8), meanDailyP95: expect.closeTo(330.8571, 3) },
      comparison: { errorRate: expect.closeTo(0.026950828, 8), meanDailyP95: expect.closeTo(1058.7143, 3) },
    });
  });

  it('selects Search as the leading deterioration candidate and Reports by observed latency rank', () => {
    const result = detectAttentionServices(loadRecords(source).records);
    expect(result.primaryDeterioration?.service).toBe('search');
    expect(result.persistentLatency?.service).toBe('reports');
  });

  it('filters records by both service and inclusive date boundaries', () => {
    const rows = filterRecords(loadRecords(source).records, { service: 'search', from: '2026-10-24', to: '2026-10-30' });
    expect(rows).toHaveLength(7);
    expect(rows.every((row) => row.service === 'search' && row.date >= '2026-10-24' && row.date <= '2026-10-30')).toBe(true);
  });
});


