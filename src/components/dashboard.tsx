"use client";
import { Activity, AlertTriangle, ArrowUpRight, ArrowUpDown, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Database, Filter, Gauge, Search, ShieldAlert, WalletCards, TrendingUp, Minus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import {
  completeDailySeries, compareWindows, deriveComparisonWindows, DEFAULT_ATTENTION_RULES, detectAttentionServices, filterRecords, spendStats,
  type DataQuality, type ServiceRecord,
} from '@/lib/service-data';

type Metric = 'errorRate' | 'p95_ms';
type SortKey = 'service' | 'requests' | 'errors' | 'errorRate' | 'latestP95' | 'validSpend';
type Props = { records: ServiceRecord[]; quality: DataQuality };
const colors = ['#147a63', '#d05a32', '#5485b8', '#a879b1', '#b28a2f', '#4c98a3', '#6972a6', '#84a46a'];
const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
const number = (value: number) => new Intl.NumberFormat('en-US').format(value);
const money = (value: number) => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const serviceName = (service: string) => service.split('-').map((part) => part === 'api' ? 'API' : part[0].toUpperCase() + part.slice(1)).join(' ');
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function dateRange(from: string, to: string) {
  const days: string[] = [];
  const cursor = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  while (cursor <= end) { days.push(cursor.toISOString().slice(0, 10)); cursor.setUTCDate(cursor.getUTCDate() + 1); }
  return days;
}

function QualityPanel({ quality }: { quality: DataQuality }) {
  const [expanded, setExpanded] = useState(false);
  const issueTypes = [quality.exactDuplicates > 0, quality.conflicts.length > 0, quality.missingServiceDays.length > 0, quality.nullLatency.length > 0, quality.negativeCosts.length > 0, quality.invalidErrorCounts.length > 0].filter(Boolean).length;
  return <section className="rounded-2xl border border-[#e6e9e7] bg-white p-5 shadow-[0_3px_14px_rgba(21,41,31,.025)]" aria-labelledby="quality-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f1f4f1] text-[#66756c]"><Database size={18}/></span><div><h2 id="quality-heading" className="font-semibold">Data quality</h2><p className="mt-0.5 text-sm text-[#71808b]">{issueTypes} issue types identified · {quality.exactDuplicates} exact duplicate removed · {quality.conflicts.length} conflicted key(s)</p></div></div>
      <button onClick={() => setExpanded(!expanded)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6e9e7] px-3 py-2 text-sm font-medium text-[#4f5f68] hover:bg-[#f7f9f7]" aria-expanded={expanded}>{expanded ? 'Hide details' : 'Inspect findings'}<ChevronDown size={15} className={expanded ? 'rotate-180 transition' : 'transition'}/></button>
    </div>
    <p className="mt-1 text-xs leading-relaxed text-[#65736b]">This panel lists data-quality issues in the supplied source. It does not by itself indicate service downtime.</p>
    <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
      <QualityItem icon={<Check size={15}/>} label="Exact duplicate" detail={`${quality.exactDuplicates} row(s) removed`}/>
      <QualityItem icon={<AlertTriangle size={15}/>} label="Conflicts" detail={`${quality.conflicts.length} key(s) quarantined; unresolved, not missing`}/>
      <QualityItem icon={<CalendarDays size={15}/>} label="Missing days" detail={`${quality.missingServiceDays.length} unobserved service-day(s)`}/>
      <QualityItem icon={<CircleHelp size={15}/>} label="Missing latency" detail={`${quality.nullLatency.length} null p95 value(s)`}/>
      <QualityItem icon={<WalletCards size={15}/>} label="Invalid costs" detail={`${quality.negativeCosts.length} negative cost(s) excluded`}/>
      <QualityItem icon={<AlertTriangle size={15}/>} label="Error counts" detail={`${quality.invalidErrorCounts.length} row(s) have errors > requests`}/>
    </div>
    {expanded && <div id="quality-findings" className="mt-5 border-t border-[#edf0ed] pt-5" aria-label="Data quality findings">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h3 className="text-sm font-semibold text-[#29373e]">Findings and handling</h3><p className="mt-1 text-xs text-[#77847d]">Source records and the way each issue affects dashboard metrics.</p></div><span className="rounded-full bg-[#f1f4f1] px-2.5 py-1 text-xs font-semibold text-[#637168]">{issueTypes} categories</span></div>
      <div className="grid gap-3 xl:grid-cols-2">
        {quality.conflicts.map((conflict) => <section key={`${conflict.date}-${conflict.service}`} className="rounded-xl border border-[#efd8cb] bg-[#fff9f5] p-4 xl:col-span-2" aria-label={`Quarantined ${serviceName(conflict.service)} records for ${shortDate(conflict.date)}`}>
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#fbe9df] text-[#a65334]"><AlertTriangle size={17}/></span><div><div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold text-[#593d31]">{serviceName(conflict.service)} · {shortDate(conflict.date)}</h4><span className="rounded-full border border-[#ecc8b6] bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#a65334]">Unresolved conflict</span></div><p className="mt-1 text-xs leading-relaxed text-[#795c4e]">Two different records share this service/date. Both are quarantined from calculations; neither has been selected or reassigned.</p></div></div><span className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#9b735f]">{conflict.records.length} source records</span></div>
          <div className="mt-4 grid gap-2 md:grid-cols-2">{conflict.records.map((row) => <article key={`${row.sourceService}-${row.requests}`} className="rounded-lg border border-[#f0e3dc] bg-white p-3.5"><p className="mb-3 text-xs font-semibold text-[#44514a]">{row.sourceService}<span className="ml-2 font-normal text-[#849088]">{row.region}</span></p><dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4"><QualityValue label="Requests" value={number(row.requests)}/><QualityValue label="Errors" value={number(row.errors)}/><QualityValue label="Daily p95" value={row.p95_ms === null ? 'Unavailable' : `${number(row.p95_ms)} ms`}/><QualityValue label="Reported cost" value={money(row.cost_usd)}/></dl></article>)}</div>
          <p className="mt-3 flex items-center gap-2 text-[11px] font-medium text-[#88583f]"><ShieldAlert size={14}/>Quarantined: requests, errors, latency and cost from both records are excluded.</p>
        </section>)}
        {quality.exactDuplicateKeys.length > 0 && <QualityGroup icon={<Check size={15}/>} title="Exact duplicates removed" count={quality.exactDuplicates} tone="green">{quality.exactDuplicateKeys.map((row, index) => <QualityFinding key={`${row.date}-${row.service}-${index}`} label={`${serviceName(row.service)} · ${shortDate(row.date)}`} detail="An exact copy was removed before aggregation."/> )}</QualityGroup>}
        {quality.missingServiceDays.length > 0 && <QualityGroup icon={<CalendarDays size={15}/>} title="Missing service-days" count={quality.missingServiceDays.length} tone="amber">{quality.missingServiceDays.map((row) => <QualityFinding key={`${row.date}-${row.service}`} label={`${serviceName(row.service)} · ${shortDate(row.date)}`} detail="No source record exists. Values remain unknown; no interpolation was applied."/> )}</QualityGroup>}
        {quality.nullLatency.length > 0 && <QualityGroup icon={<CircleHelp size={15}/>} title="Latency unavailable" count={quality.nullLatency.length} tone="violet">{quality.nullLatency.map((row) => <QualityFinding key={`${row.date}-${row.service}`} label={`${serviceName(row.service)} · ${shortDate(row.date)}`} detail="p95 is null. Traffic and errors remain included; latency is not treated as zero."/> )}</QualityGroup>}
        {quality.negativeCosts.length > 0 && <QualityGroup icon={<WalletCards size={15}/>} title="Invalid costs" count={quality.negativeCosts.length} tone="blue">{quality.negativeCosts.map((row) => <QualityFinding key={`${row.date}-${row.service}`} label={`${serviceName(row.service)} · ${shortDate(row.date)}`} detail={`${money(row.cost)} is excluded from spend totals only.`}/> )}</QualityGroup>}
        {quality.invalidErrorCounts.length > 0 && <QualityGroup icon={<AlertTriangle size={15}/>} title="Error counts need review" count={quality.invalidErrorCounts.length} tone="amber">{quality.invalidErrorCounts.map((row) => <QualityFinding key={`${row.date}-${row.service}`} label={`${serviceName(row.service)} · ${shortDate(row.date)}`} detail={`${number(row.errors)} errors exceeds ${number(row.requests)} requests. Retained in calculations; affected rates are provisional.`}/> )}</QualityGroup>}
      </div>
    </div>}
  </section>;
}
function QualityItem({ icon, label, detail }: { icon: React.ReactNode; label: string; detail: string }) {
  return <div className="rounded-xl border border-[#edf0ed] bg-[#fbfcfb] p-3"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.08em] text-[#7b8882]">{icon}{label}</div><p className="mt-2 text-sm text-[#3d4a50]">{detail}</p></div>;
}
function QualityGroup({ icon, title, count, tone, children }: { icon: React.ReactNode; title: string; count: number; tone: 'green' | 'amber' | 'violet' | 'blue'; children: React.ReactNode }) {
  const styles = { green: 'border-[#dcebe0] bg-[#f8fbf8] text-[#39745c]', amber: 'border-[#eee5cf] bg-[#fdfbf6] text-[#8b6b2c]', violet: 'border-[#e8e1ee] bg-[#fbf9fc] text-[#755a92]', blue: 'border-[#dfe8ed] bg-[#f8fafb] text-[#557c94]' }[tone];
  return <section className={`rounded-xl border p-4 ${styles}`}><div className="mb-3 flex items-center justify-between gap-2"><h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.08em]">{icon}{title}</h4><span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold">{count}</span></div><ul className="space-y-2">{children}</ul></section>;
}
function QualityFinding({ label, detail }: { label: string; detail: string }) {
  return <li className="rounded-lg border border-white/80 bg-white/75 px-3 py-2.5"><p className="text-xs font-semibold text-[#33423a]">{label}</p><p className="mt-1 text-xs leading-relaxed text-[#66746d]">{detail}</p></li>;
}
function QualityValue({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-[10px] font-semibold uppercase tracking-wide text-[#8a958e]">{label}</dt><dd className="mt-0.5 text-xs font-semibold tabular-nums text-[#35423b]">{value}</dd></div>;
}
function MetricButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-pressed={active} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${active ? 'bg-white text-[#27453a] shadow-[0_1px_4px_rgba(18,42,30,.12)]' : 'text-[#77847d] hover:text-[#34443b]'}`}>{children}</button>;
}
function Kpi({ icon, label, value, detail, accent, delta }: { icon: React.ReactNode; label: string; value: string; detail: string; accent: 'orange' | 'green' | 'blue'; delta?: { label: string; adverse: boolean } | null }) {
  const tone = { orange: 'bg-[#fff2ea] text-[#b45734]', green: 'bg-[#eaf5ef] text-[#1a7c62]', blue: 'bg-[#edf3f7] text-[#557c94]' }[accent];
  return <article className="rounded-2xl border border-[#e6e9e7] bg-white p-4 shadow-[0_3px_14px_rgba(21,41,31,.025)] sm:p-5"><div className="flex items-center gap-2.5"><span className={`grid h-8 w-8 place-items-center rounded-lg ${tone}`}>{icon}</span><p className="text-xs font-semibold text-[#708078]">{label}</p></div><p className="mt-4 text-[27px] font-semibold leading-none tracking-[-.045em] tabular-nums">{value}</p><p className="mt-2.5 text-[11px] text-[#8a958e]">{detail}</p>{delta && <p className={`mt-2 flex items-center gap-1 text-xs font-semibold ${delta.adverse ? 'text-[#b45734]' : 'text-[#1a7c62]'}`}>{delta.label.includes('No comparable') ? <Minus size={13}/> : <TrendingUp size={13}/>} {delta.label}</p>}</article>;
}

export default function Dashboard({ records, quality }: Props) {
  const [service, setService] = useState('all');
  const [selectedService, setSelectedService] = useState('');
  const firstDate = records[0]?.date ?? '';
  const latestDate = records.at(-1)?.date ?? '';
  const [from, setFrom] = useState(firstDate);
  const [to, setTo] = useState(latestDate);
  const [metric, setMetric] = useState<Metric>('errorRate');
  const [sortKey, setSortKey] = useState<SortKey>('errorRate');
  const [ascending, setAscending] = useState(false);

  const services = useMemo(() => [...new Set(records.map((row) => row.service))].sort(), [records]);
  const comparisonWindows = deriveComparisonWindows(records);
  const tableServices = useMemo(() => services.filter((name) => service === 'all' || name === service), [services, service]);
  const visible = useMemo(() => filterRecords(records, { service, from, to }), [records, from, to, service]);
  const serviceAttention = useMemo(() => detectAttentionServices(records.filter((row) => service === 'all' || row.service === service), DEFAULT_ATTENTION_RULES, comparisonWindows), [records, service, comparisonWindows]);
  const datasetPersistentLatency = useMemo(() => detectAttentionServices(records).persistentLatency, [records]);
  const requests = visible.reduce((sum, row) => sum + row.requests, 0);
  const errors = visible.reduce((sum, row) => sum + row.errors, 0);
  const errorRate = requests ? errors / requests : 0;
  const spend = spendStats(visible, tableServices.length * dateRange(from, to).length);
  const averageSpend = spend.averageReportedDailySpend;
  const selected = selectedService || null;
  const selectedRows = selected ? visible.filter((row) => row.service === selected) : [];
  const selectedRequests = selectedRows.reduce((sum, row) => sum + row.requests, 0);
  const selectedErrors = selectedRows.reduce((sum, row) => sum + row.errors, 0);
  const selectedLatest = selectedRows.at(-1);

  const serviceData = useMemo(() => tableServices.map((name) => {
    const rows = visible.filter((row) => row.service === name);
    const req = rows.reduce((sum, row) => sum + row.requests, 0);
    const err = rows.reduce((sum, row) => sum + row.errors, 0);
    const costRows = rows.filter((row) => row.cost_usd >= 0);
    const latest = rows.at(-1);
    const expectedDays = dateRange(from, to).length;
    const observedDays = new Set(rows.map((row) => row.date)).size;
    const conflictDays = quality.conflicts.filter((item) => item.service === name && item.date >= from && item.date <= to).length;
    const provisionalErrors = quality.invalidErrorCounts.filter((item) => item.service === name && item.date >= from && item.date <= to).length;
    const missingDays = Math.max(0, expectedDays - observedDays - conflictDays);
    const latestIsStale = Boolean(latest && latest.date < to);
    const coverageLabel = conflictDays > 0 ? 'Conflicted'
      : !rows.length ? 'No data'
      : missingDays > 0 ? latestIsStale ? 'Stale' : 'Incomplete'
      : latest?.p95_ms == null ? 'Latency missing' : 'Observed';
    const coverageFindings = [
      conflictDays > 0 ? `${conflictDays} conflicted service-day(s) quarantined` : null,
      missingDays > 0 ? `${missingDays} missing service-day(s)` : null,
      latestIsStale ? `latest usable observation ${latest?.date ?? '—'} is before ${to}` : null,
      rows.length > 0 && latest?.p95_ms == null ? 'latest p95 is unavailable' : null,
      provisionalErrors > 0 ? `${provisionalErrors} row(s) have errors greater than requests; rate is provisional` : null,
    ].filter((finding): finding is string => finding !== null);
    const coverageDetail = rows.length
      ? `${observedDays}/${expectedDays} days observed · latest ${latest?.date ?? '—'}`
      : conflictDays > 0 ? 'No usable records; conflicted source rows were quarantined' : 'No usable records in this range';
    return {
      service: name, region: latest?.region ?? '—', requests: rows.length ? req : null,
      errors: rows.length ? err : null, errorRate: req ? err / req : null,
      latestP95: latest?.p95_ms ?? null,
      validSpend: costRows.length ? costRows.reduce((sum, row) => sum + row.cost_usd, 0) : null,
      latestDate: latest?.date ?? '', status: coverageLabel, coverageLabel, coverageDetail,
      observedDays, expectedDays, missingDays, conflictDays, latestIsStale,
      provisionalErrors, coverageFindings,
    };
  }), [tableServices, visible, from, to, quality.conflicts]);
  const sortedServices = [...serviceData].sort((a, b) => {
    const av = a[sortKey] ?? Number.NEGATIVE_INFINITY;
    const bv = b[sortKey] ?? Number.NEGATIVE_INFINITY;
    const compare = typeof av === 'string' ? av.localeCompare(String(bv)) : Number(av) - Number(bv);
    return ascending ? compare : -compare;
  });

  const filteredServices = selectedService ? [selectedService] : tableServices;
  const chartRows = useMemo(() => completeDailySeries(visible, filteredServices, from, to, metric), [visible, filteredServices.join(','), from, to, metric]);
  const compareDates = { from: comparisonWindows?.baseline.from ?? firstDate, to: comparisonWindows?.current.to ?? latestDate };
  const comparisonAvailable = Boolean(comparisonWindows && from <= compareDates.from && to >= compareDates.to);
  const comparableRows = records.filter((row) => row.date >= compareDates.from && row.date <= compareDates.to);
  const primaryServiceForComparison = service === 'all' ? (serviceAttention.primaryDeterioration?.service ?? 'search') : service;
  const comparison = compareWindows(comparableRows, primaryServiceForComparison);
  const baseline = comparison.baseline;
  const current = comparison.comparison;
  const enoughComparisonData = service === 'all' ? serviceAttention.comparisons.length > 0 && serviceAttention.comparisons.every((item) => item.status !== 'unknown') : (serviceAttention.comparisons.find((item) => item.service === service)?.status ?? 'unknown') !== 'unknown';
  const unknownServiceCount = serviceAttention.comparisons.filter((item) => item.status === 'unknown').length;
  const primary = serviceAttention.primaryDeterioration;
  const persistent = service === 'all' || datasetPersistentLatency?.service === service ? datasetPersistentLatency : null;
  const selectedCoverage = service === 'all' ? 'available' : serviceAttention.comparisons.find((item) => item.service === service)?.status ?? 'unknown';
  const attentionSignals = serviceAttention.comparisons.filter((item) => item.status === 'high' || item.status === 'watch');
  const attentionCount = attentionSignals.length;
  const reviewServiceNames = [...new Set([...attentionSignals.map((item) => item.service), ...(persistent ? [persistent.service] : [])])];
  const reviewServiceCount = reviewServiceNames.length;
  const bannerIsUnknown = !comparisonAvailable || !enoughComparisonData || selectedCoverage === 'unknown';
  const allClear = !bannerIsUnknown && reviewServiceCount === 0;
  const bannerTone = bannerIsUnknown ? 'border-[#e1e7e2] bg-[#f7f9f7]' : allClear ? 'border-[#cbe4d3] bg-[#f2faf4]' : primary?.status === 'high' ? 'border-[#efc7b8] bg-[#fff5ef]' : 'border-[#f1d7c9] bg-[#fff8f3]';
  const bannerIconTone = bannerIsUnknown ? 'bg-[#eef1ef] text-[#68766e]' : allClear ? 'bg-[#e2f3e8] text-[#287453]' : primary?.status === 'high' ? 'bg-[#ffe3d6] text-[#b33f23]' : 'bg-[#fff0dd] text-[#a76b27]';
  const bannerBadgeTone = bannerIsUnknown ? 'border-[#dfe6e1] text-[#68766e]' : allClear ? 'border-[#cbe4d3] text-[#287453]' : primary?.status === 'high' ? 'border-[#efc7b8] text-[#a13a23]' : 'border-[#f0d3ac] text-[#916126]';
  const chartThresholdService = selectedService || (service === 'all' ? null : service);
  const chartP95Threshold = chartThresholdService && comparisonAvailable
    ? compareWindows(records, chartThresholdService).baseline.medianDailyP95
    : null;
  
  const prevFrom = comparisonWindows?.baseline.from ?? ''; const prevTo = comparisonWindows?.baseline.to ?? '';
  const lastFrom = comparisonWindows?.current.from ?? ''; const lastTo = comparisonWindows?.current.to ?? '';
  const comparisonForKpis = service === 'all' ? records : records.filter((row) => row.service === service);
  const previousKpiRows = comparisonForKpis.filter((row) => row.date >= prevFrom && row.date <= prevTo);
  const currentKpiRows = comparisonForKpis.filter((row) => row.date >= lastFrom && row.date <= lastTo);
  const rateFor = (rows: ServiceRecord[]) => { const r = rows.reduce((s, x) => s + x.requests, 0); return r ? rows.reduce((s, x) => s + x.errors, 0) / r : null; };
  const spendFor = (rows: ServiceRecord[]) => {
    const daily = new Map<string, number>(); rows.filter((x) => x.cost_usd >= 0).forEach((x) => daily.set(x.date, (daily.get(x.date) ?? 0) + x.cost_usd));
    return daily.size ? [...daily.values()].reduce((a, b) => a + b, 0) / daily.size : null;
  };
  const priorRate = rateFor(previousKpiRows); const currentRate = rateFor(currentKpiRows);
  const priorSpend = spendFor(previousKpiRows); const currentSpend = spendFor(currentKpiRows);
  const rateDelta = priorRate !== null && priorRate > 0 && currentRate !== null ? ((currentRate - priorRate) / priorRate) * 100 : null;
  const spendDelta = priorSpend !== null && priorSpend > 0 && currentSpend !== null ? ((currentSpend - priorSpend) / priorSpend) * 100 : null;
  const provisionalErrorRate = quality.invalidErrorCounts.some((item) => item.date >= from && item.date <= to && (service === 'all' || item.service === service));
  const quickRangeStart = (days: number) => {
    const end = new Date(`${latestDate}T00:00:00.000Z`);
    const start = new Date(end); start.setUTCDate(start.getUTCDate() - days + 1);
    const candidate = start.toISOString().slice(0,10);
    return candidate < firstDate ? firstDate : candidate;
  };
  const quickRange = (days: number) => { setFrom(quickRangeStart(days)); setTo(latestDate); };
  const clearFilters = () => { setService('all'); setSelectedService(''); setFrom(firstDate); setTo(latestDate); };
  const healthLabel = (name: string) => {
    const status = serviceAttention.comparisons.find((item) => item.service === name)?.status ?? 'unknown';
    return status === 'high' ? 'Needs investigation' : status === 'watch' ? 'Watch' : status === 'none' ? 'No alert trigger' : 'Unknown';
  };
  const onSort = (key: SortKey) => { if (sortKey === key) setAscending(!ascending); else { setSortKey(key); setAscending(false); } };
  const sortButton = (label: string, key: SortKey) => <button className="inline-flex items-center gap-1 text-left text-[11px] font-semibold uppercase tracking-[.07em] text-[#77847d] hover:text-[#26343c]" onClick={() => onSort(key)}>{label}<ArrowUpDown size={12}/></button>;

  return <main className="mx-auto min-h-screen max-w-[1440px] px-4 pb-12 pt-5 sm:px-7 lg:px-10">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8e3] pb-5">
      <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#153f35] text-white"><Activity size={21}/></div><div><div className="flex items-center gap-2"><span className="text-[17px] font-bold tracking-[-.03em]">ServicePulse</span><span className="rounded-full bg-[#e8f1eb] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[.1em] text-[#49725c]">Operations</span></div><p className="mt-0.5 text-xs text-[#7b8781]">Morning service review</p></div></div>
      <div className="flex items-center gap-2 rounded-lg border border-[#e1e7e2] bg-white px-3 py-2 text-xs text-[#66746d]"><Clock3 size={14}/><span>Latest data · {latestDate ? shortDate(latestDate) + ', ' + latestDate.slice(0,4) : 'Unavailable'}</span></div>
    </header>

    <div className="mt-7 flex flex-wrap items-end justify-between gap-5">
      <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#738079]">Service operations overview</p><h1 className="mt-1.5 text-[28px] font-semibold tracking-[-.045em] sm:text-[34px]">Good morning, Operations<span className="text-[#168064]">.</span></h1><p className="mt-1 text-sm text-[#75827c]">A clear view of reliability, performance, and daily spend.</p></div>
      <div className="flex flex-wrap items-end gap-2.5">
        <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[.08em] text-[#7a8780]"><span>Service</span><span className="relative"><Filter size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f8c86]"/><select aria-label="Filter by service" value={service} onChange={(e) => { setService(e.target.value); setSelectedService(''); }} className="h-10 min-w-44 appearance-none rounded-lg border border-[#dfe6e0] bg-white pl-9 pr-9 text-sm font-medium normal-case tracking-normal text-[#29373e] outline-none focus:border-[#168064]"><option value="all">All services</option>{services.map((name) => <option value={name} key={name}>{serviceName(name)}</option>)}</select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#7f8c86]"/></span></label>
        <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[.08em] text-[#7a8780]"><span>From</span><input aria-label="Start date" type="date" value={from} min={firstDate} max={latestDate} onChange={(e) => { setFrom(e.currentTarget.value); if (e.currentTarget.value > to) setTo(e.currentTarget.value); }} className="h-10 rounded-lg border border-[#dfe6e0] bg-white px-3 text-sm font-medium normal-case tracking-normal text-[#29373e] outline-none focus:border-[#168064]"/></label>
        <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[.08em] text-[#7a8780]"><span>To</span><input aria-label="End date" type="date" value={to} min={from} max={latestDate} onChange={(e) => setTo(e.currentTarget.value)} className="h-10 rounded-lg border border-[#dfe6e0] bg-white px-3 text-sm font-medium normal-case tracking-normal text-[#29373e] outline-none focus:border-[#168064]"/></label>
      </div>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="mr-1 text-[#7a8780]">Quick range</span>
      {[7,14,30].map((days) => <button key={days} aria-pressed={from === quickRangeStart(days) && to === latestDate} onClick={() => quickRange(days)} className={`rounded-md border px-2.5 py-1.5 font-medium ${from === quickRangeStart(days) && to === latestDate ? 'border-[#a9cabc] bg-[#edf6f0] text-[#28694f]' : 'border-[#dfe6e0] bg-white text-[#506057] hover:bg-[#f4f8f5]'}`}>Last {days} days</button>)}
      {(service !== 'all' || from !== firstDate || to !== latestDate) && <button onClick={clearFilters} className="ml-1 rounded-md px-2.5 py-1.5 font-semibold text-[#147a63] underline underline-offset-2">Clear filters</button>}
      <span className="ml-auto text-[#7a8780]">{new Set(visible.map((row) => row.service)).size} of {services.length} services with data in range</span>
    </div>

    <section className={`relative mt-6 overflow-hidden rounded-2xl border p-5 sm:p-6 ${bannerTone}`} aria-labelledby="attention-title">
      <div className="relative flex flex-wrap items-start justify-between gap-5">
        <div className="flex max-w-3xl gap-4"><span className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${bannerIconTone}`}>{allClear ? <Check size={20}/> : <ShieldAlert size={20}/>}</span><div><div className="flex flex-wrap items-center gap-2"><p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#a45739]">Operational attention</p><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${bannerBadgeTone}`}>{!comparisonAvailable ? 'Comparison unavailable' : unknownServiceCount > 0 ? `${unknownServiceCount} services unknown · ${reviewServiceCount} to review` : `${reviewServiceCount} services to review`}</span></div><h2 id="attention-title" className="mt-1 text-lg font-semibold tracking-[-.02em]">{!comparisonAvailable ? 'The selected range does not include both comparison windows.' : !enoughComparisonData || selectedCoverage === 'unknown' ? `Insufficient observations to assess this comparison${service === 'all' && unknownServiceCount > 0 ? `; ${unknownServiceCount} service(s) remain Unknown` : ''}.` : allClear ? 'All clear.' : primary ? `${serviceName(primary.service)} needs investigation.` : persistent ? `${serviceName(persistent.service)} remains a persistent latency concern.` : 'A service needs review.'}</h2><p className="mt-1.5 text-sm leading-relaxed text-[#6c625d]">{!comparisonAvailable ? `The comparison is ${shortDate(prevFrom)}–${shortDate(prevTo)} versus ${shortDate(lastFrom)}–${shortDate(lastTo)}. Select a range that contains both windows; this is not an all-clear state.` : primary ? `${serviceName(primary.service)}: weighted error rate ${pct(primary.baseline.errorRate)} → ${pct(primary.current.errorRate)}; median observed daily p95 ${Math.round(primary.baseline.medianDailyP95 ?? 0)} → ${Math.round(primary.current.medianDailyP95 ?? 0)} ms. Review ${serviceName(primary.service)} deploys and dependencies since ${shortDate(lastFrom)}; the dataset does not establish a cause.${service === 'all' && persistent ? ` ${serviceName(persistent.service)} remains the persistent latency concern at a median ${Math.round(persistent.median ?? 0)} ms.` : ''}` : enoughComparisonData && persistent ? `Median observed daily p95 is ${Math.round(persistent.median ?? 0)} ms across ${persistent.observations} observations.${service === 'all' ? ' This is a persistent concern, not a newly detected deterioration.' : ' Compare with the service objective.'}` : enoughComparisonData ? 'No service crossed the configured relative thresholds.' : 'Some services lack enough observations for a reliable comparison.'}</p></div></div>
      </div>
    </section>
    <details className="mt-2 rounded-xl border border-[#e6e9e7] bg-white px-4 py-3 text-xs text-[#647169]">
      <summary className="cursor-pointer font-semibold text-[#46564d]">Why are services flagged?</summary>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2"><p><strong>Needs investigation:</strong> error rate is at least 2× the previous window and above 1%, and median daily p95 is up at least 50%.</p><p><strong>Watch:</strong> either deterioration condition is met. <strong>No alert trigger</strong> means neither condition was met. These are heuristics, not SLOs or proof of a cause.</p><p>At least 5 of 7 daily records and 4 daily p95 observations per window are required; otherwise health is Unknown.</p><p>Error rows greater than requests are retained and marked provisional; they can push the calculated rate above 100% until source data is reconciled.</p></div>
    </details>

    <section className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Key operational indicators">
      <Kpi icon={<AlertTriangle size={17}/>} label="Services needing attention" value={comparisonAvailable ? String(reviewServiceCount) : '—'} detail={comparisonAvailable ? (reviewServiceNames.length ? reviewServiceNames.map(serviceName).join(' · ') : 'No threshold or persistent latency concern') : 'Comparison unavailable'} accent="orange"/>
      <Kpi icon={<Activity size={17}/>} label={`Weighted error rate${provisionalErrorRate ? ' · provisional' : ''}`} value={requests ? pct(errorRate) : 'Unavailable'} detail={`${number(errors)} errors / ${number(requests)} requests in selected range${provisionalErrorRate ? ' · includes errors > requests' : ''}`} accent="green"
        delta={!comparisonAvailable || rateDelta === null ? null : { label: `${rateDelta > 0 ? '+' : ''}${rateDelta.toFixed(1)}% vs previous 7 days`, adverse: rateDelta > 0 }}/>
      <Kpi icon={<WalletCards size={17}/>} label="Average reported daily spend" value={averageSpend === null ? 'Unavailable' : money(averageSpend)} detail={`${spend.validCostRows}/${spend.expectedCostRows} expected service-day costs · ${(spend.coverage * 100).toFixed(1)}% coverage`} accent="blue"
        delta={!comparisonAvailable || spendDelta === null ? null : { label: `${spendDelta > 0 ? '+' : ''}${spendDelta.toFixed(1)}% vs previous 7 days`, adverse: spendDelta > 0 }}/>
    </section>
    <p className="mt-2 text-xs text-[#718078]" aria-live="polite">Comparison: {comparisonWindows ? `${shortDate(prevFrom)}–${shortDate(prevTo)} vs ${shortDate(lastFrom)}–${shortDate(lastTo)}` : 'unavailable (no dates in the dataset)'}. {comparisonAvailable ? 'These consecutive 7-day calendar windows are anchored to the latest dataset date and do not move with the reporting filter.' : `The selected range ${shortDate(from)}–${shortDate(to)} does not include both comparison windows; comparison KPIs are unavailable.`}</p>

    {selected && <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dce9e1] bg-[#f4faf6] px-4 py-3" aria-label="Selected service metrics"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#178065]"/><p className="text-sm font-semibold">{serviceName(selected)} <span className="font-normal text-[#738079]">· {selectedLatest?.region ?? 'No observations in range'}</span></p></div><div className="flex flex-wrap gap-4 text-xs tabular-nums text-[#5e6d65]"><span>{selectedRows.length ? number(selectedRequests) : 'Unavailable'} requests</span><span>{selectedRows.length ? number(selectedErrors) : 'Unavailable'} errors</span><span>{selectedRequests ? pct(selectedErrors / selectedRequests) : 'Unavailable'} error rate</span><span>{selectedLatest?.p95_ms == null ? 'p95 unavailable' : `${number(selectedLatest.p95_ms)} ms · ${shortDate(selectedLatest.date)}`}</span></div><button onClick={() => setSelectedService('')} className="rounded-md p-1 text-[#68766e] hover:bg-white" aria-label="Clear service selection">×</button></section>}

    <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,.85fr)]">
      <section className="rounded-2xl border border-[#e6e9e7] bg-white p-5 shadow-[0_3px_14px_rgba(21,41,31,.025)] sm:p-6" aria-labelledby="trend-title">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#edf5f0] text-[#24765e]"><Gauge size={16}/></span><h2 id="trend-title" className="font-semibold tracking-[-.02em]">Performance trend</h2></div><p className="mt-1.5 text-xs text-[#7a8780]">Daily observations · {shortDate(from)} — {shortDate(to)}</p></div><div className="inline-flex rounded-lg border border-[#e4e9e5] bg-[#f7f9f7] p-1"><MetricButton active={metric === 'errorRate'} onClick={() => setMetric('errorRate')}>Error rate</MetricButton><MetricButton active={metric === 'p95_ms'} onClick={() => setMetric('p95_ms')}>p95 latency</MetricButton></div></div>
        <div className="mt-5 h-[280px] w-full" aria-label={`${metric === 'errorRate' ? 'Error rate' : 'p95 latency'} trend chart`}>
          {chartRows.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={chartRows} margin={{ top: 5, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#edf0ed" strokeDasharray="3 4"/><XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} tick={{ fill: '#87938c', fontSize: 11 }} minTickGap={28}/><YAxis tickFormatter={(value) => metric === 'errorRate' ? `${(value * 100).toFixed(value < .01 ? 2 : value < .1 ? 1 : 0)}%` : `${value}`} tickLine={false} axisLine={false} width={48} tick={{ fill: '#87938c', fontSize: 11 }} domain={['auto','auto']}/><Tooltip labelFormatter={(value) => shortDate(String(value))} formatter={(value, name) => [value == null ? 'Unavailable' : metric === 'errorRate' ? pct(Number(value)) : `${number(Number(value))} ms`, serviceName(String(name))]} contentStyle={{ border: '1px solid #e6e9e7', borderRadius: 10, fontSize: 12 }}/><Legend iconType="circle" iconSize={7} wrapperStyle={{ paddingTop: 16, fontSize: 11, color: '#6f7c75' }}/>
            {metric === 'errorRate' && <ReferenceLine y={DEFAULT_ATTENTION_RULES.minErrorRate} stroke="#b45734" strokeDasharray="5 4" label={{ value: '1% threshold', fill: '#a45739', fontSize: 10, position: 'insideTopRight' }}/>}
            {metric === 'p95_ms' && chartP95Threshold !== null && <ReferenceLine y={chartP95Threshold * (1 + DEFAULT_ATTENTION_RULES.minLatencyIncrease)} stroke="#b45734" strokeDasharray="5 4" label={{ value: '50% above baseline', fill: '#a45739', fontSize: 10, position: 'insideTopRight' }}/>}
            {filteredServices.map((name) => <Line key={name} type="monotone" dataKey={name} name={name} stroke={colors[services.indexOf(name) % colors.length]} strokeWidth={selected ? 2.6 : 2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} connectNulls={false} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer> : <div className="grid h-full place-items-center rounded-xl bg-[#fafbfa] text-sm text-[#7c8982]">No observations in this date range.</div>}
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-[#edf0ed] pt-3 text-[11px] text-[#77847d]"><CircleHelp size={13}/>{metric === 'p95_ms' ? 'Each point is an observed daily p95. Null and missing days are gaps; daily p95 values are not combined.' : 'Each point is daily errors divided by daily requests. Missing days are gaps.'}</div>
      </section>

      <section className="rounded-2xl border border-[#e6e9e7] bg-white p-5 shadow-[0_3px_14px_rgba(21,41,30,.025)] sm:p-6" aria-labelledby="focus-title">
        <div className="flex items-center justify-between"><div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f1eef7] text-[#755a92]"><Search size={16}/></span><h2 id="focus-title" className="font-semibold tracking-[-.02em]">Signals to review</h2></div><p className="mt-1.5 text-xs text-[#7a8780]">Threshold-based, with coverage checks</p></div><span className="rounded-full bg-[#f4f2f7] px-2.5 py-1 text-xs font-semibold text-[#76658a]">{attentionCount}</span></div>
        <div className="mt-4 space-y-3">
          {attentionSignals.map((item) => <button key={item.service} onClick={() => setSelectedService(item.service)} className="w-full rounded-xl border border-[#f0dfd6] bg-[#fffaf7] p-4 text-left transition hover:border-[#e6bfae]"><div className="flex items-start justify-between gap-2"><div><span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#a45839]">{item.status === 'high' ? 'High priority' : 'Watch'}</span><h3 className="mt-1 font-semibold">{serviceName(item.service)}</h3></div><ArrowUpRight size={15} className="mt-1 text-[#9a6a57]"/></div><p className="mt-2 text-xs leading-relaxed text-[#6f625c]">Weighted error rate {pct(item.baseline.errorRate)} → {pct(item.current.errorRate)}; median observed daily p95 {Math.round(item.baseline.medianDailyP95 ?? 0)} → {Math.round(item.current.medianDailyP95 ?? 0)} ms.</p><p className="mt-2 text-[11px] font-medium text-[#9c5738]">Investigate recent changes and service dependencies; no cause is established.</p></button>)}
          {attentionSignals.length === 0 && <p className="rounded-xl bg-[#f8faf8] p-4 text-sm text-[#748079]">{comparisonAvailable ? 'No service crossed the configured thresholds. Services with insufficient data are marked unknown.' : 'The fixed comparison is outside the selected reporting range.'}</p>}
          {persistent && <button onClick={() => setSelectedService(persistent.service)} className="w-full rounded-xl border border-[#e8e7ed] bg-[#fbfafd] p-4 text-left transition hover:border-[#cbc5d7]"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#76658a]">Persistent latency · {(persistent.coverage * 100).toFixed(0)}% coverage</span><h3 className="mt-1 font-semibold">{serviceName(persistent.service)}</h3><p className="mt-2 text-xs text-[#6e6875]">Median observed daily p95: {Math.round(persistent.median ?? 0)} ms across {persistent.observations} observations. Validate against its service objective.</p></button>}
        </div>
      </section>
    </div>

    <section className="mt-5 overflow-hidden rounded-2xl border border-[#e6e9e7] bg-white shadow-[0_3px_14px_rgba(21,41,31,.025)]" aria-labelledby="health-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#edf0ed] px-5 py-4 sm:px-6">
        <div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#edf4f5] text-[#4d7880]"><Activity size={16}/></span><h2 id="health-title" className="font-semibold tracking-[-.02em]">Service observations</h2></div>
          <p className="mt-1.5 text-xs text-[#7a8780]">{serviceData.length} services · health uses the comparison windows above; data coverage describes the selected period</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#7a8780]"><CircleHelp size={13}/>Health and data coverage are assessed separately</span>
      </div>
      <div className="border-b border-[#edf0ed] bg-[#fbfcfb] px-5 py-3 sm:px-6">
        <p className="text-xs font-semibold text-[#526159]">Coverage guide</p>
        <div className="mt-2 grid gap-2 text-xs text-[#65736b] sm:grid-cols-2 xl:grid-cols-3">
          <p><strong className="text-[#39745c]">Observed</strong> — a usable record exists for every selected day and the latest p95 is present.</p>
          <p><strong className="text-[#8b6b2c]">Stale</strong> — the latest usable record is earlier than the selected end date.</p>
          <p><strong className="text-[#8b6b2c]">Incomplete</strong> — one or more selected service-days have no usable record.</p>
          <p><strong className="text-[#a45739]">Conflicted</strong> — multiple different source rows share the same service/date; all are excluded.</p>
          <p><strong className="text-[#8b6b2c]">Latency missing</strong> — traffic row exists, but its p95 value is null.</p>
          <p><strong className="text-[#8b6b2c]">No data</strong> — no usable row exists for this service in the selected range.</p>
        </div>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1190px] border-collapse text-left"><thead><tr className="border-b border-[#edf0ed] bg-[#fafbfa]">
        <th className="px-5 py-3">{sortButton('Service','service')}</th>
        <th className="px-3 py-3 text-[11px] font-semibold uppercase tracking-[.07em] text-[#77847d]">Service health</th>
        <th className="px-3 py-3 text-[11px] font-semibold uppercase tracking-[.07em] text-[#77847d]">Data coverage</th>
        <th className="px-3 py-3 text-[11px] font-semibold uppercase tracking-[.07em] text-[#77847d]">Region</th>
        <th className="px-3 py-3">{sortButton('Requests','requests')}</th>
        <th className="px-3 py-3">{sortButton('Errors','errors')}</th>
        <th className="px-3 py-3">{sortButton('Error rate','errorRate')}</th>
        <th className="px-3 py-3">{sortButton('Latest p95','latestP95')}</th>
        <th className="px-3 py-3">{sortButton('Reported spend','validSpend')}</th>
      </tr></thead>
      <tbody>{sortedServices.map((row) => {
        const statusColor = row.status === 'Observed' ? 'text-[#39745c] bg-[#edf6ef]' : row.status === 'Conflicted' ? 'text-[#a45739] bg-[#fff0e8]' : 'text-[#8b6b2c] bg-[#fbf4e5]';
        const health = healthLabel(row.service);
        const healthTone = health === 'Needs investigation' ? 'text-[#a13a23] bg-[#fff0e8]' : health === 'Watch' ? 'text-[#916126] bg-[#fbf4e5]' : health === 'Unknown' ? 'text-[#68766e] bg-[#eef1ef]' : 'text-[#39745c] bg-[#edf6ef]';
        return <tr key={row.service} className={`border-b border-[#f0f2f0] transition hover:bg-[#f8faf8] ${selectedService === row.service ? 'bg-[#f1f8f4]' : ''}`}>
          <td className="px-5 py-3.5"><button onClick={() => setSelectedService(selectedService === row.service ? '' : row.service)} className="flex items-center gap-2.5 text-left"><span className="h-2 w-2 rounded-full" style={{ background: colors[services.indexOf(row.service) % colors.length] }}/><span className="font-semibold text-[#2d3a40] hover:text-[#147a63]">{serviceName(row.service)}</span>{selectedService === row.service && <span className="text-[10px] text-[#6c8173]">selected</span>}</button></td>
          <td className="px-3 py-3.5"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${healthTone}`}>{health}</span></td>
          <td className="px-3 py-3.5">
            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${statusColor}`}>{row.coverageLabel}</span>
            <p className="mt-1 text-[10px] text-[#65736b]">{row.coverageDetail}</p>
            {row.coverageFindings.length > 0 && <ul className="mt-1 space-y-0.5 text-[10px] text-[#8b6b2c]" aria-label="Additional coverage findings">{row.coverageFindings.map((finding) => <li key={finding}>• {finding}</li>)}</ul>}
          </td>
          <td className="px-3 py-3.5 text-xs text-[#697770]">{row.region}</td>
          <td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.requests == null ? '—' : number(row.requests)}</td>
          <td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.errors == null ? '—' : number(row.errors)}</td>
          <td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.errorRate == null ? '—' : <>{pct(row.errorRate)}{row.provisionalErrors > 0 && <span className="ml-1 font-sans text-[10px] text-[#a45739]" title={`${row.provisionalErrors} source row(s) have errors greater than requests`}>provisional</span>}</>}</td>
          <td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.latestP95 == null ? <span className="text-[#929e98]">Unavailable</span> : `${number(row.latestP95)} ms`}</td>
          <td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.validSpend == null ? '—' : money(row.validSpend)}</td>
        </tr>;
      })}</tbody></table></div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[11px] text-[#7e8a83] sm:px-6"><span>Click a service row to inspect its metrics and trend. Missing and conflicted days remain unknown.</span><span>Spend is reported, not guaranteed complete; error rate is errors ÷ requests.</span></div>
    </section>

    <div className="mt-5"><QualityPanel quality={quality}/></div>
    <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3e8e4] pt-4 text-[11px] text-[#8a958e]"><span>ServicePulse · Historical usage review · {shortDate(firstDate)}–{shortDate(latestDate)}, {latestDate.slice(0,4)}</span><span>Insights are relative to this dataset; no service objectives or root causes are inferred.</span></footer>
  </main>;
}
