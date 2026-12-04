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

export type DataQuality = {
  rawCount: number;
  exactDuplicates: number;
  exactDuplicateKeys: { date: string; service: string }[];
  conflicts: { date: string; service: string; records: ServiceRecord[] }[];
  nullLatency: { date: string; service: string }[];
  negativeCosts: { date: string; service: string; cost: number }[];
  missingServiceDays: { date: string; service: string }[];
};

export type LoadResult = { records: ServiceRecord[]; rawCount: number; quality: DataQuality };

function canonical(value: Record<string, unknown>): string {
  return JSON.stringify(Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function loadRecords(input: unknown): LoadResult {
  if (!Array.isArray(input)) throw new Error('Service data must be an array');
  const raw = input.map((value, index): ServiceRecord => {
    if (!isRecord(value)) throw new Error(`Invalid record at row ${index + 1}`);
    const { date, service, region, requests, errors, p95_ms, cost_usd } = value;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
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
    if (seen.has(key)) {
      exactDuplicates += 1;
      exactDuplicateKeys.push({ date: row.date, service: row.service });
    }
    else { seen.add(key); unique.push(row); }
  }

  const byDayAndService = new Map<string, ServiceRecord[]>();
  for (const row of unique) {
    const key = `${row.date}|${row.service}`;
    byDayAndService.set(key, [...(byDayAndService.get(key) ?? []), row]);
  }
  const conflicts = [...byDayAndService.entries()]
    .filter(([, rows]) => rows.length > 1)
    .map(([key, rows]) => {
      const [date, service] = key.split('|');
      return { date, service, records: rows };
    });
  const conflictKeys = new Set(conflicts.map(({ date, service }) => `${date}|${service}`));
  const records = unique
    .filter((row) => !conflictKeys.has(`${row.date}|${row.service}`))
    .sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));

  const dates = [...new Set(raw.map((row) => row.date))].sort();
  const services = [...new Set(raw.map((row) => row.service))].sort();
  const present = new Set(unique.map((row) => `${row.date}|${row.service}`));
  const quality: DataQuality = {
    rawCount: raw.length,
    exactDuplicates,
    exactDuplicateKeys,
    conflicts,
    nullLatency: records.filter((row) => row.p95_ms === null).map(({ date, service }) => ({ date, service })),
    negativeCosts: records.filter((row) => row.cost_usd < 0).map(({ date, service, cost_usd }) => ({ date, service, cost: cost_usd })),
    missingServiceDays: dates.flatMap((date) => services
      .filter((service) => !present.has(`${date}|${service}`))
      .map((service) => ({ date, service }))),
  };
  return { records, rawCount: raw.length, quality };
}

export function analyzeRecords(records: ServiceRecord[]) {
  const totalRequests = records.reduce((sum, row) => sum + row.requests, 0);
  const totalErrors = records.reduce((sum, row) => sum + row.errors, 0);
  const validSpend = records.reduce((sum, row) => sum + (row.cost_usd >= 0 ? row.cost_usd : 0), 0);
  const latencyRows = records.filter((row) => row.p95_ms !== null);
  const worstLatency = latencyRows.reduce<ServiceRecord | null>((worst, row) =>
    !worst || row.p95_ms! > worst.p95_ms! ? row : worst, null);
  return {
    totalRequests, totalErrors,
    errorRate: totalRequests ? totalErrors / totalRequests : 0,
    validSpend,
    averageDailySpend: validSpend / new Set(records.map((row) => row.date)).size,
    worstLatency: worstLatency ? { service: worstLatency.service, date: worstLatency.date, value: worstLatency.p95_ms! } : null,
  };
}

function windowStats(records: ServiceRecord[], service: string, from: string, to: string) {
  const rows = records.filter((row) => row.service === service && row.date >= from && row.date <= to);
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors, 0);
  const latency = rows.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]);
  return {
    requests, errors, errorRate: requests ? errors / requests : 0,
    meanDailyP95: latency.length ? latency.reduce((a, b) => a + b, 0) / latency.length : null,
    observations: rows.length,
  };
}

export function compareSearchWindows(records: ServiceRecord[]) {
  return {
    baseline: windowStats(records, 'search', '2026-10-17', '2026-10-23'),
    comparison: windowStats(records, 'search', '2026-10-24', '2026-10-30'),
  };
}

export function detectAttentionServices(records: ServiceRecord[]) {
  const services = [...new Set(records.map((row) => row.service))];
  const comparisons = services.map((service) => {
    const baseline = windowStats(records, service, '2026-10-17', '2026-10-23');
    const current = windowStats(records, service, '2026-10-24', '2026-10-30');
    const score = baseline.observations && current.observations && baseline.errorRate > 0 &&
      baseline.meanDailyP95 && current.meanDailyP95
      ? Math.sqrt((current.errorRate / baseline.errorRate) * (current.meanDailyP95 / baseline.meanDailyP95))
      : -1;
    return { service, baseline, current, score };
  }).filter((item) => item.score >= 0).sort((a, b) => b.score - a.score);
  const meanLatency = services.map((service) => {
    const values = records.filter((row) => row.service === service && row.p95_ms !== null).map((row) => row.p95_ms!);
    return { service, mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : -1 };
  }).sort((a, b) => b.mean - a.mean);
  const primary = comparisons[0];
  const persistent = meanLatency.find((item) => item.service !== primary?.service && item.mean >= 0);
  return {
    primaryDeterioration: primary ? { ...primary, comparison: compareSearchWindows(records) } : null,
    persistentLatency: persistent ?? null,
  };
}

export function serviceSummaries(records: ServiceRecord[]) {
  const services = [...new Set(records.map((row) => row.service))];
  return services.map((service) => {
    const rows = records.filter((row) => row.service === service);
    const latest = rows.at(-1);
    const totalRequests = rows.reduce((sum, row) => sum + row.requests, 0);
    const totalErrors = rows.reduce((sum, row) => sum + row.errors, 0);
    const validCosts = rows.filter((row) => row.cost_usd >= 0).reduce((sum, row) => sum + row.cost_usd, 0);
    const latencyValues = rows.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]);
    return {
      service, region: latest?.region ?? '', latestDate: latest?.date ?? '',
      latestP95: latest?.p95_ms ?? null,
      totalRequests, totalErrors,
      errorRate: totalRequests ? totalErrors / totalRequests : 0,
      validSpend: validCosts,
      meanDailyP95: latencyValues.length ? latencyValues.reduce((a, b) => a + b, 0) / latencyValues.length : null,
    };
  });
}

export function dailySeries(records: ServiceRecord[]) {
  return records.map((row) => ({
    date: row.date, service: row.service,
    errorRate: row.requests ? row.errors / row.requests : null,
    p95_ms: row.p95_ms,
  }));
}
export type RecordFilter = { service?: string; from?: string; to?: string };

export function filterRecords(records: ServiceRecord[], filter: RecordFilter): ServiceRecord[] {
  return records.filter((row) =>
    (!filter.service || filter.service === 'all' || row.service === filter.service) &&
    (!filter.from || row.date >= filter.from) &&
    (!filter.to || row.date <= filter.to),
  );
}
