export type ServiceRecord = {
  date: string;
  service: string;
  sourceService: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
};

export type CoverageStatus = 'observed' | 'missing' | 'conflicted';
export type DataQuality = {
  rawCount: number;
  exactDuplicates: number;
  exactDuplicateKeys: { date: string; service: string }[];
  conflicts: { date: string; service: string; records: ServiceRecord[] }[];
  nullLatency: { date: string; service: string }[];
  negativeCosts: { date: string; service: string; cost: number }[];
  invalidErrorCounts: { date: string; service: string; errors: number; requests: number }[];
  missingServiceDays: { date: string; service: string }[];
};
export type LoadResult = { records: ServiceRecord[]; rawCount: number; quality: DataQuality };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function canonical(value: Record<string, unknown>): string {
  return JSON.stringify(Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])));
}
function keyFor(date: string, service: string): string { return `${date}| ${service}`; }

export function loadRecords(input: unknown): LoadResult {
  if (!Array.isArray(input)) throw new Error('Service data must be an array');
  const raw = input.map((value, index): ServiceRecord => {
    if (!isRecord(value)) throw new Error(`Invalid record at row ${index + 1}`);
    const { date, service, region, requests, errors, p95_ms, cost_usd } = value;
    if (typeof date !== 'string' || !isCalendarDate(date) ||
      typeof service !== 'string' || !service.trim() || typeof region !== 'string' ||
      !Number.isFinite(requests) || !Number.isFinite(errors) || Number(requests) < 0 || Number(errors) < 0 ||
      (p95_ms !== null && (!Number.isFinite(p95_ms) || Number(p95_ms) < 0)) || !Number.isFinite(cost_usd)) {
      throw new Error(`Invalid service record at row ${index + 1}`);
    }
    return {
      date, service: service.trim().toLowerCase(), sourceService: service,
      region, requests: Number(requests), errors: Number(errors),
      p95_ms: p95_ms === null ? null : Number(p95_ms), cost_usd: Number(cost_usd),
    };
  });

  const unique: ServiceRecord[] = [];
  const seen = new Set<string>();
  let exactDuplicates = 0;
  const exactDuplicateKeys: { date: string; service: string }[] = [];
  for (const row of raw) {
    const key = canonical(row);
    if (seen.has(key)) { exactDuplicates += 1; exactDuplicateKeys.push({ date: row.date, service: row.service }); }
    else { seen.add(key); unique.push(row); }
  }
  const byDayAndService = new Map<string, ServiceRecord[]>();
  for (const row of unique) {
    const key = keyFor(row.date, row.service);
    byDayAndService.set(key, [...(byDayAndService.get(key) ?? []), row]);
  }
  const conflicts = [...byDayAndService.entries()].filter(([, rows]) => rows.length > 1).map(([key, rows]) => {
    const [date, service] = key.split('| ');
    return { date, service, records: rows };
  });
  const conflictKeys = new Set(conflicts.map(({ date, service }) => keyFor(date, service)));
  const records = unique.filter((row) => !conflictKeys.has(keyFor(row.date, row.service)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  const conflictKeySet = new Set(conflicts.map(({ date, service }) => keyFor(date, service)));
  const dates = [...new Set(raw.map((row) => row.date))].sort();
  const services = [...new Set(raw.map((row) => row.service))].sort();
  const observed = new Set(records.map((row) => keyFor(row.date, row.service)));
  const quality: DataQuality = {
    rawCount: raw.length, exactDuplicates, exactDuplicateKeys, conflicts,
    nullLatency: records.filter((row) => row.p95_ms === null).map(({ date, service }) => ({ date, service })),
    negativeCosts: records.filter((row) => row.cost_usd < 0).map(({ date, service, cost_usd }) => ({ date, service, cost: cost_usd })),
    invalidErrorCounts: records.filter((row) => row.errors > row.requests).map(({ date, service, errors, requests }) => ({ date, service, errors, requests })),
    missingServiceDays: dates.flatMap((date) => services.filter((service) =>
      !observed.has(keyFor(date, service)) && !conflictKeySet.has(keyFor(date, service)))
      .map((service) => ({ date, service }))),
  };
  return { records, rawCount: raw.length, quality };
}

export function windowStats(records: ServiceRecord[], service: string, from: string, to: string) {
  const rows = records.filter((row) => row.service === service && row.date >= from && row.date <= to);
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors, 0);
  const latency = rows.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]);
  return {
    requests, errors, errorRate: requests ? errors / requests : 0,
    meanDailyP95: latency.length ? latency.reduce((a, b) => a + b, 0) / latency.length : null,
    medianDailyP95: latency.length ? [...latency].sort((a, b) => a - b)[Math.floor(latency.length / 2)] : null,
    latencyObservations: latency.length, observations: rows.length,
  };
}
export function compareWindows(records: ServiceRecord[], service: string, baselineFrom = '2026-10-17', baselineTo = '2026-10-23', currentFrom = '2026-10-24', currentTo = '2026-10-30') {
  return {
    baseline: windowStats(records, service, baselineFrom, baselineTo),
    comparison: windowStats(records, service, currentFrom, currentTo),
  };
}
export function compareSearchWindows(records: ServiceRecord[]) {
  return compareWindows(records, 'search');
}
export type AttentionRules = { minErrorRate: number; errorRateMultiplier: number; minLatencyIncrease: number; persistentLatencyMs: number; minLatencyCoverage: number };
export const DEFAULT_ATTENTION_RULES: AttentionRules = {
  minErrorRate: 0.01, errorRateMultiplier: 2, minLatencyIncrease: 0.5,
  persistentLatencyMs: 800, minLatencyCoverage: 0.7,
};
export function detectAttentionServices(records: ServiceRecord[], rules = DEFAULT_ATTENTION_RULES) {
  const services = [...new Set(records.map((row) => row.service))];
  const comparisons = services.map((service) => {
    const { baseline, comparison: current } = compareWindows(records, service);
    const hasCoverage = baseline.observations >= 5 && current.observations >= 5 &&
      baseline.latencyObservations >= 4 && current.latencyObservations >= 4;
    if (!hasCoverage) return { service, baseline, current, score: null, errorTrigger: false, latencyTrigger: false, status: 'unknown' as const };
    const errorTrigger = current.errorRate >= baseline.errorRate * rules.errorRateMultiplier && current.errorRate > rules.minErrorRate;
    const latencyTrigger = baseline.meanDailyP95 !== null && current.meanDailyP95 !== null &&
      current.meanDailyP95 >= baseline.meanDailyP95 * (1 + rules.minLatencyIncrease);
    const score = baseline.meanDailyP95 && current.meanDailyP95
      ? Math.sqrt((current.errorRate / Math.max(baseline.errorRate, 0.000001)) * (current.meanDailyP95 / baseline.meanDailyP95))
      : null;
    const status = errorTrigger && latencyTrigger ? 'high' as const : errorTrigger || latencyTrigger ? 'watch' as const : 'none' as const;
    return { service, baseline, current, score, errorTrigger, latencyTrigger, status };
  });
  const flagged = comparisons.filter((item) => item.status === 'high' || item.status === 'watch')
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const latencyRank = services.map((service) => {
    const rows = records.filter((row) => row.service === service);
    const values = rows.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]);
    const expected = new Set(rows.map((row) => row.date)).size || 30;
    const coverage = values.length / Math.max(expected, 1);
    return {
      service, mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
      median: values.length ? [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] : null,
      observations: values.length, expectedObservations: 30, coverage: values.length / 30,
    };
  }).filter((item) => item.mean !== null && item.coverage >= rules.minLatencyCoverage)
    .sort((a, b) => (b.mean ?? 0) - (a.mean ?? 0));
  const primary = flagged[0] ?? null;
  const persistent = latencyRank.find((item) => item.service !== primary?.service) ?? null;
  return {
    comparisons,
    primaryDeterioration: primary ? { ...primary, comparison: compareSearchWindows(records) } : null,
    persistentLatency: persistent,
  };
}
export type RecordFilter = { service?: string; from?: string; to?: string };
export function filterRecords(records: ServiceRecord[], filter: RecordFilter): ServiceRecord[] {
  return records.filter((row) =>
    (!filter.service || filter.service === 'all' || row.service === filter.service) &&
    (!filter.from || row.date >= filter.from) &&
    (!filter.to || row.date <= filter.to),
  );
}
export function completeDailySeries(records: ServiceRecord[], services: string[], from: string, to: string, metric: 'errorRate' | 'p95_ms') {
  const byKey = new Map(records.map((row) => [keyFor(row.date, row.service), row]));
  const days: string[] = [];
  const cursor = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  while (cursor <= end) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days.map((date) => {
    const point: Record<string, string | number | null> = { date };
    services.forEach((service) => {
      const row = byKey.get(keyFor(date, service));
      point[service] = !row ? null : metric === 'errorRate'
        ? (row.requests > 0 ? row.errors / row.requests : null)
        : row.p95_ms;
    });
    return point;
  });
}
export type SpendCoverage = { reportedSpend: number; averageReportedDailySpend: number | null; validCostRows: number; expectedCostRows: number; coverage: number };
export function spendStats(records: ServiceRecord[], expectedServiceDays: number) : SpendCoverage {
  const validRows = records.filter((row) => row.cost_usd >= 0);
  const days = new Set(validRows.map((row) => row.date));
  const reportedSpend = validRows.reduce((sum, row) => sum + row.cost_usd, 0);
  const expectedCostRows = expectedServiceDays;
  return {
    reportedSpend,
    averageReportedDailySpend: days.size ? reportedSpend / days.size : null,
    validCostRows: validRows.length,
    expectedCostRows,
    coverage: expectedCostRows ? validRows.length / expectedCostRows : 0,
  };
}
