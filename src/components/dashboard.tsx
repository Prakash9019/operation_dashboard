"use client";
import { Activity, ArrowDownRight, ArrowUpRight, AlertTriangle, ArrowUpDown, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Database, Filter, Gauge, Search, ShieldAlert, WalletCards } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { filterRecords, type DataQuality, type ServiceRecord } from '@/lib/service-data';

type Attention = ReturnType<typeof import('@/lib/service-data').detectAttentionServices>;
type Props = { records: ServiceRecord[]; quality: DataQuality; attention: Attention };
type Metric = 'errorRate' | 'p95_ms';
type SortKey = 'service' | 'requests' | 'errors' | 'errorRate' | 'latestP95' | 'validSpend';
const colors = ['#147a63', '#d05a32', '#5485b8', '#a879b1', '#b28a2f', '#4c98a3', '#6972a6', '#84a46a'];
const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
const number = (value: number) => new Intl.NumberFormat('en-US').format(value);
const money = (value: number) => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const serviceName = (service: string) => service.split('-').map((part) => part === 'api' ? 'API' : part[0].toUpperCase() + part.slice(1)).join(' ');
const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function QualityPanel({ quality }: { quality: DataQuality }) {
  const [expanded, setExpanded] = useState(false);
  const types = [quality.exactDuplicates > 0, quality.conflicts.length > 0, quality.missingServiceDays.length > 0, quality.nullLatency.length > 0, quality.negativeCosts.length > 0].filter(Boolean).length;
  const duplicate = quality.exactDuplicateKeys[0];
  const conflict = quality.conflicts[0];
  const missing = quality.missingServiceDays[0];
  const missingLatency = quality.nullLatency[0];
  const invalidCost = quality.negativeCosts[0];
  return <section className="rounded-2xl border border-[#e6e9e7] bg-white p-5 shadow-[0_3px_14px_rgba(21,41,31,.025)]" aria-labelledby="quality-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f1f4f1] text-[#66756c]"><Database size={18}/></span><div><h2 id="quality-heading" className="font-semibold">Data quality</h2><p className="mt-0.5 text-sm text-[#71808b]">{types} issue types identified in the source records</p></div></div>
      <button onClick={() => setExpanded(!expanded)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6e9e7] px-3 py-2 text-sm font-medium text-[#4f5f68] hover:bg-[#f7f9f7]" aria-expanded={expanded}>{expanded ? 'Hide details' : 'Inspect findings'}<ChevronDown size={15} className={expanded ? 'rotate-180 transition' : 'transition'}/></button>
    </div>
    <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
      <QualityItem icon={<Check size={15}/>} label="Exact duplicate" detail={`${quality.exactDuplicates} ${quality.exactDuplicates === 1 ? 'row' : 'rows'} removed${duplicate ? ` · ${serviceName(duplicate.service)} · ${shortDate(duplicate.date)}` : ''}`}/>
      <QualityItem icon={<AlertTriangle size={15}/>} label="Conflicting key" detail={`${quality.conflicts.length} ${quality.conflicts.length === 1 ? 'key' : 'keys'} · both rows quarantined${conflict ? ` · ${serviceName(conflict.service)} · ${shortDate(conflict.date)}` : ''}`}/>
      <QualityItem icon={<CalendarDays size={15}/>} label="Missing service-day" detail={`${quality.missingServiceDays.length} ${quality.missingServiceDays.length === 1 ? 'record' : 'records'}${missing ? ` · ${serviceName(missing.service)} · ${shortDate(missing.date)}` : ''}`}/>
      <QualityItem icon={<CircleHelp size={15}/>} label="Missing latency" detail={`${quality.nullLatency.length} null p95 ${quality.nullLatency.length === 1 ? 'value' : 'values'} excluded`}/>
      <QualityItem icon={<WalletCards size={15}/>} label="Invalid cost" detail={`${quality.negativeCosts.length} negative ${quality.negativeCosts.length === 1 ? 'cost' : 'costs'} excluded`}/>
    </div>
    {expanded && <div className="mt-4 rounded-xl bg-[#f7f9f7] p-4 text-sm text-[#58666e]">
      {quality.conflicts.map((conflict) => <div key={`${conflict.date}-${conflict.service}`}><p className="font-semibold text-[#26343c]">{serviceName(conflict.service)} · {shortDate(conflict.date)} — quarantined from aggregates</p><ul className="mt-2 space-y-1">{conflict.records.map((row) => <li key={`${row.sourceService}-${row.requests}`} className="tabular-nums">{row.sourceService}: {number(row.requests)} requests · {number(row.errors)} errors · {row.p95_ms} ms · {money(row.cost_usd)}</li>)}</ul></div>)}
      {quality.nullLatency.length > 0 && <p className="mt-3">Null latency: {quality.nullLatency.map((row) => `${serviceName(row.service)} · ${shortDate(row.date)}`).join(', ')}. Requests and errors are retained.</p>}
      {quality.negativeCosts.map((row) => <p key={`${row.date}-${row.service}`} className="mt-2">{serviceName(row.service)} · {shortDate(row.date)} cost of {money(row.cost)} is excluded from spend totals.</p>)}
      {quality.missingServiceDays.map((row) => <p key={`${row.date}-${row.service}`} className="mt-2">{serviceName(row.service)} · {shortDate(row.date)} has no record; traffic remains unknown, not zero.</p>)}
    </div>}
  </section>;
}

function QualityItem({ icon, label, detail }: { icon: React.ReactNode; label: string; detail: string }) {
  return <div className="rounded-xl border border-[#edf0ed] bg-[#fbfcfb] p-3"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.08em] text-[#7b8882]">{icon}{label}</div><p className="mt-2 text-sm text-[#3d4a50]">{detail}</p></div>;
}

export default function Dashboard({ records, quality, attention }: Props) {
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
  const visible = useMemo(() => filterRecords(records, { service, from, to }), [records, from, to, service]);
  const requests = visible.reduce((sum, row) => sum + row.requests, 0);
  const errors = visible.reduce((sum, row) => sum + row.errors, 0);
  const errorRate = requests ? errors / requests : 0;
  const spendByDate = new Map<string, number>();
  visible.forEach((row) => { if (row.cost_usd >= 0) spendByDate.set(row.date, (spendByDate.get(row.date) ?? 0) + row.cost_usd); });
  const spendDays = [...spendByDate.values()];
  const averageSpend = spendDays.length ? spendDays.reduce((a, b) => a + b, 0) / spendDays.length : 0;
  const concernServices = [attention.primaryDeterioration?.service, attention.persistentLatency?.service].filter(Boolean);
  const relevantConcerns = concernServices.filter((name) => service === 'all' || name === service);
  const concernCount = relevantConcerns.length;
  const selected = selectedService || null;
  const selectedRows = selected ? visible.filter((row) => row.service === selected) : [];
  const selectedRequests = selectedRows.reduce((sum, row) => sum + row.requests, 0);
  const selectedErrors = selectedRows.reduce((sum, row) => sum + row.errors, 0);
  const selectedLatest = selectedRows.at(-1);

  const filteredServices = useMemo(() => selectedService ? [selectedService] : services.filter((name) => service === 'all' || service === name), [services, service, selectedService]);
  const tableServices = useMemo(() => services.filter((name) => service === 'all' || service === name), [services, service]);
  const serviceData = useMemo(() => tableServices.map((name) => {
    const rows = visible.filter((row) => row.service === name);
    const req = rows.reduce((sum, row) => sum + row.requests, 0);
    const err = rows.reduce((sum, row) => sum + row.errors, 0);
    const costs = rows.filter((row) => row.cost_usd >= 0).reduce((sum, row) => sum + row.cost_usd, 0);
    const latest = rows.at(-1);
    const validCostRows = rows.filter((row) => row.cost_usd >= 0).length;
    return { service: name, region: latest?.region ?? '—', requests: rows.length ? req : null, errors: rows.length ? err : null, errorRate: req ? err / req : null, latestP95: latest?.p95_ms ?? null, validSpend: validCostRows ? costs : null, latestDate: latest?.date ?? '' };
  }), [tableServices, visible]);
  const sortedServices = [...serviceData].sort((a, b) => {
    const av = a[sortKey] ?? Number.NEGATIVE_INFINITY;
    const bv = b[sortKey] ?? Number.NEGATIVE_INFINITY;
    const compare = typeof av === 'string' ? av.localeCompare(String(bv)) : Number(av) - Number(bv);
    return ascending ? compare : -compare;
  });

  const chartRows = useMemo(() => {
    const grouped = new Map<string, Record<string, string | number | null>>();
    visible.forEach((row) => {
      const point = grouped.get(row.date) ?? { date: row.date };
      point[row.service] = metric === 'errorRate' ? (row.requests ? row.errors / row.requests : null) : row.p95_ms;
      grouped.set(row.date, point);
    });
    return [...grouped.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }, [visible, metric]);

  const comparison = attention.primaryDeterioration?.comparison;
  const searchSelected = service === 'all' || service === attention.primaryDeterioration?.service;
  const reportSelected = service === 'all' || service === attention.persistentLatency?.service;
  const signalWindowVisible = from <= '2026-10-17' && to >= '2026-10-30';
  const signalCount = signalWindowVisible ? concernCount : 0;

  const onSort = (key: SortKey) => { if (sortKey === key) setAscending(!ascending); else { setSortKey(key); setAscending(false); } };
  const sortButton = (label: string, key: SortKey) => <button className="inline-flex items-center gap-1 text-left text-[11px] font-semibold uppercase tracking-[.07em] text-[#77847d] hover:text-[#26343c]" onClick={() => onSort(key)}>{label}<ArrowUpDown size={12}/></button>;

  return <main className="mx-auto min-h-screen max-w-[1440px] px-4 pb-12 pt-5 sm:px-7 lg:px-10">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8e3] pb-5">
      <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#153f35] text-white"><Activity size={21}/></div><div><div className="flex items-center gap-2"><span className="text-[17px] font-bold tracking-[-.03em]">ServicePulse</span><span className="rounded-full bg-[#e8f1eb] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[.1em] text-[#49725c]">Operations</span></div><p className="mt-0.5 text-xs text-[#7b8781]">Morning service review</p></div></div>
      <div className="flex items-center gap-2 rounded-lg border border-[#e1e7e2] bg-white px-3 py-2 text-xs text-[#66746d]"><Clock3 size={14}/><span>Latest data · {new Date(`${latestDate}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span></div>
    </header>

    <div className="mt-7 flex flex-wrap items-end justify-between gap-5">
      <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#738079]">Service operations overview</p><h1 className="mt-1.5 text-[28px] font-semibold tracking-[-.045em] sm:text-[34px]">Good morning, Operations<span className="text-[#168064]">.</span></h1><p className="mt-1 text-sm text-[#75827c]">A clear view of reliability, performance, and daily spend.</p></div>
      <div className="flex flex-wrap items-end gap-2.5">
        <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[.08em] text-[#7a8780]"><span>Service</span><span className="relative"><Filter size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7f8c86]"/><select aria-label="Filter by service" value={service} onChange={(e) => { setService(e.target.value); setSelectedService(''); }} className="h-10 min-w-44 appearance-none rounded-lg border border-[#dfe6e0] bg-white pl-9 pr-9 text-sm font-medium normal-case tracking-normal text-[#29373e] outline-none focus:border-[#168064]"><option value="all">All services</option>{services.map((name) => <option value={name} key={name}>{serviceName(name)}</option>)}</select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#7f8c86]"/></span></label>
        <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[.08em] text-[#7a8780]"><span>From</span><input aria-label="Start date" type="date" value={from} min={firstDate} max={latestDate} onChange={(e) => setFrom(e.currentTarget.value)} onInput={(e) => setFrom(e.currentTarget.value)} className="h-10 rounded-lg border border-[#dfe6e0] bg-white px-3 text-sm font-medium normal-case tracking-normal text-[#29373e] outline-none focus:border-[#168064]"/></label>
        <label className="grid gap-1 text-[11px] font-semibold uppercase tracking-[.08em] text-[#7a8780]"><span>To</span><input aria-label="End date" type="date" value={to} min={from} max={latestDate} onChange={(e) => setTo(e.currentTarget.value)} onInput={(e) => setTo(e.currentTarget.value)} className="h-10 rounded-lg border border-[#dfe6e0] bg-white px-3 text-sm font-medium normal-case tracking-normal text-[#29373e] outline-none focus:border-[#168064]"/></label>
      </div>
    </div>

    <section className="relative mt-6 overflow-hidden rounded-2xl border border-[#f1d7c9] bg-[#fff8f3] p-5 sm:p-6" aria-labelledby="attention-title">
      <div className="absolute -right-5 -top-16 h-48 w-48 rounded-full border-[30px] border-[#fae9dd] opacity-60"/>
      <div className="relative flex flex-wrap items-start justify-between gap-5">
        <div className="flex max-w-3xl gap-4"><span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ffe7d9] text-[#b74b26]"><ShieldAlert size={20}/></span><div><div className="flex flex-wrap items-center gap-2"><p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#a45739]">Operational attention</p><span className="rounded-full border border-[#f0cbb8] px-2 py-0.5 text-[10px] font-semibold text-[#9e5031]">{signalCount} services to review</span></div><h2 id="attention-title" className="mt-1 text-lg font-semibold tracking-[-.02em]">{signalWindowVisible ? 'Search shows the clearest deterioration signal.' : 'No comparison signal in the selected dates.'}</h2><p className="mt-1.5 text-sm leading-relaxed text-[#6c625d]">{signalWindowVisible && comparison ? <>Across Oct 17–23 vs Oct 24–30, Search’s weighted error rate moved from <strong className="font-semibold text-[#35434a]">{pct(comparison.baseline.errorRate)}</strong> to <strong className="font-semibold text-[#a44726]">{pct(comparison.comparison.errorRate)}</strong>, and mean daily p95 moved from <strong className="font-semibold text-[#35434a]">{Math.round(comparison.baseline.meanDailyP95 ?? 0)} ms</strong> to <strong className="font-semibold text-[#a44726]">{Math.round(comparison.comparison.meanDailyP95 ?? 0)} ms</strong>. Reports is the highest persistent latency concern in the observed period.</> : <>The selected range does not overlap the Oct 17–30 comparison window. Choose a date range that includes the comparison to review the deterioration signal.</>}</p></div></div>
        {signalWindowVisible && <button onClick={() => { setService('all'); setSelectedService(attention.primaryDeterioration?.service ?? ''); setFrom('2026-10-17'); setTo('2026-10-30'); }} className="relative inline-flex h-10 items-center gap-2 rounded-lg bg-[#a84d2c] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#8f3e22]">Review Search<ArrowUpRight size={15}/></button>}
      </div>
    </section>

    <section className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Key operational indicators">
      <Kpi icon={<AlertTriangle size={17}/>} label="Services needing attention" value={String(signalCount)} detail={`${signalCount ? relevantConcerns.map((name) => serviceName(name!)).join(' · ') : 'No comparison signal'} · Oct 17–30`} accent="orange"/>
      <Kpi icon={<Activity size={17}/>} label="Weighted error rate" value={requests ? pct(errorRate) : 'Unavailable'} detail={`${number(errors)} errors / ${number(requests)} requests`} accent="green"/>
      <Kpi icon={<WalletCards size={17}/>} label="Average daily spend" value={spendDays.length ? money(averageSpend) : 'Unavailable'} detail={`Across ${spendDays.length} days with valid cost data`} accent="blue"/>
    </section>

    {selected && <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dce9e1] bg-[#f4faf6] px-4 py-3" aria-label="Selected service metrics"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#178065]"/><p className="text-sm font-semibold">{serviceName(selected)} <span className="font-normal text-[#738079]">· {selectedLatest?.region ?? 'No observations in range'}</span></p></div><div className="flex flex-wrap gap-4 text-xs tabular-nums text-[#5e6d65]"><span>{selectedRows.length ? number(selectedRequests) : 'Unavailable'} requests</span><span>{selectedRows.length ? number(selectedErrors) : 'Unavailable'} errors</span><span>{selectedRequests ? pct(selectedErrors / selectedRequests) : 'Unavailable'} error rate</span><span>{selectedLatest?.p95_ms == null ? 'p95 unavailable' : `${number(selectedLatest.p95_ms)} ms latest p95`}</span></div><button onClick={() => setSelectedService('')} className="rounded-md p-1 text-[#68766e] hover:bg-white" aria-label="Clear service selection">×</button></section>}

    <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,.85fr)]">
      <section className="rounded-2xl border border-[#e6e9e7] bg-white p-5 shadow-[0_3px_14px_rgba(21,41,31,.025)] sm:p-6" aria-labelledby="trend-title">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#edf5f0] text-[#24765e]"><Gauge size={16}/></span><h2 id="trend-title" className="font-semibold tracking-[-.02em]">Performance trend</h2></div><p className="mt-1.5 text-xs text-[#7a8780]">Daily observations · {from === to ? shortDate(from) : `${shortDate(from)} — ${shortDate(to)}`}</p></div><div className="inline-flex rounded-lg border border-[#e4e9e5] bg-[#f7f9f7] p-1"><MetricButton active={metric === 'errorRate'} onClick={() => setMetric('errorRate')}>Error rate</MetricButton><MetricButton active={metric === 'p95_ms'} onClick={() => setMetric('p95_ms')}>p95 latency</MetricButton></div></div>
        <div className="mt-5 h-[280px] w-full" aria-label={`${metric === 'errorRate' ? 'Error rate' : 'p95 latency'} trend chart`}>
          {chartRows.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={chartRows} margin={{ top: 5, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#edf0ed" strokeDasharray="3 4"/><XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} tick={{ fill: '#87938c', fontSize: 11 }} minTickGap={28}/><YAxis tickFormatter={(value) => metric === 'errorRate' ? `${(value * 100).toFixed(value < .01 ? 2 : value < .1 ? 1 : 0)}%` : `${value}`} tickLine={false} axisLine={false} width={48} tick={{ fill: '#87938c', fontSize: 11 }} domain={['auto','auto']}/><Tooltip labelFormatter={(value) => shortDate(String(value))} formatter={(value, name) => [value == null ? 'Unavailable' : metric === 'errorRate' ? pct(Number(value)) : `${number(Number(value))} ms`, serviceName(String(name))]} contentStyle={{ border: '1px solid #e6e9e7', borderRadius: 10, fontSize: 12, boxShadow: '0 8px 24px rgba(20,40,30,.08)' }}/><Legend iconType="circle" iconSize={7} wrapperStyle={{ paddingTop: 16, fontSize: 11, color: '#6f7c75' }}/>
            {filteredServices.map((name, i) => <Line key={name} type="monotone" dataKey={name} name={name} stroke={colors[services.indexOf(name) % colors.length]} strokeWidth={selected ? 2.6 : 2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} connectNulls={false} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer> : <div className="grid h-full place-items-center rounded-xl bg-[#fafbfa] text-sm text-[#7c8982]">No observations in this date range.</div>}
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-[#edf0ed] pt-3 text-[11px] text-[#77847d]"><CircleHelp size={13}/>{metric === 'p95_ms' ? 'Each line is a service’s recorded daily p95; daily p95 values are not combined into a period p95.' : 'Daily error rates are calculated from each day’s total errors divided by total requests.'}</div>
      </section>

      <section className="rounded-2xl border border-[#e6e9e7] bg-white p-5 shadow-[0_3px_14px_rgba(21,41,31,.025)] sm:p-6" aria-labelledby="focus-title">
        <div className="flex items-center justify-between"><div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f1eef7] text-[#755a92]"><Search size={16}/></span><h2 id="focus-title" className="font-semibold tracking-[-.02em]">Signals to review</h2></div><p className="mt-1.5 text-xs text-[#7a8780]">Relative patterns in the supplied data</p></div><span className="rounded-full bg-[#f4f2f7] px-2.5 py-1 text-xs font-semibold text-[#76658a]">{signalCount}</span></div>
        <div className="mt-4 space-y-3">
          {signalWindowVisible && attention.primaryDeterioration && searchSelected && <button onClick={() => setSelectedService(attention.primaryDeterioration!.service)} className="w-full rounded-xl border border-[#f0dfd6] bg-[#fffaf7] p-4 text-left transition hover:border-[#e6bfae]"><div className="flex items-start justify-between gap-2"><div><span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#a45839]">Deterioration candidate</span><h3 className="mt-1 font-semibold">{serviceName(attention.primaryDeterioration.service)}</h3></div><ArrowUpRight size={15} className="mt-1 text-[#9a6a57]"/></div><p className="mt-2 text-xs leading-relaxed text-[#6f625c]">Oct 17–23 → 24–30: error rate {pct(attention.primaryDeterioration.baseline.errorRate)} → {pct(attention.primaryDeterioration.current.errorRate)}; mean daily p95 {Math.round(attention.primaryDeterioration.baseline.meanDailyP95 ?? 0)} → {Math.round(attention.primaryDeterioration.current.meanDailyP95 ?? 0)} ms.</p><p className="mt-2 text-[11px] font-medium text-[#9c5738]">Review regional performance and recent service changes; no cause is established by this dataset.</p></button>}
          {signalWindowVisible && attention.persistentLatency && reportSelected && <button onClick={() => setSelectedService(attention.persistentLatency!.service)} className="w-full rounded-xl border border-[#e8e7ed] bg-[#fbfafd] p-4 text-left transition hover:border-[#cbc5d7]"><div className="flex items-start justify-between gap-2"><div><span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#76658a]">Persistent latency concern</span><h3 className="mt-1 font-semibold">{serviceName(attention.persistentLatency.service)}</h3></div><ArrowUpRight size={15} className="mt-1 text-[#807391]"/></div><p className="mt-2 text-xs leading-relaxed text-[#6e6875]">Highest mean recorded daily p95 across the observed period outside the deterioration candidate: {Math.round(attention.persistentLatency.mean)} ms. Latest observed value: {records.filter((row) => row.service === attention.persistentLatency!.service).at(-1)?.p95_ms ?? 'unavailable'} ms.</p><p className="mt-2 text-[11px] font-medium text-[#76658a]">Compare with the service’s actual latency objective.</p></button>}
          {(!signalWindowVisible || (!searchSelected && !reportSelected)) && <p className="rounded-xl bg-[#f8faf8] p-4 text-sm text-[#748079]">{signalWindowVisible ? "No review signal is associated with this service in the detected comparison." : "Select October 17–30 to review the comparison signals."}</p>}
        </div>
      </section>
    </div>

    <section className="mt-5 overflow-hidden rounded-2xl border border-[#e6e9e7] bg-white shadow-[0_3px_14px_rgba(21,41,31,.025)]" aria-labelledby="health-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#edf0ed] px-5 py-4 sm:px-6"><div><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#edf4f5] text-[#4d7880]"><Activity size={16}/></span><h2 id="health-title" className="font-semibold tracking-[-.02em]">Service health</h2></div><p className="mt-1.5 text-xs text-[#7a8780]">{service === 'all' ? `${serviceData.length} services` : `${serviceData.length} selected service`} · totals for the selected period</p></div><span className="inline-flex items-center gap-1.5 text-[11px] text-[#7a8780]"><CircleHelp size={13}/>Signal labels are relative findings, not SLO states</span></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[950px] border-collapse text-left"><thead><tr className="border-b border-[#edf0ed] bg-[#fafbfa]"><th className="px-5 py-3">{sortButton('Service','service')}</th><th className="px-3 py-3 text-[11px] font-semibold uppercase tracking-[.07em] text-[#77847d]">Region</th><th className="px-3 py-3">{sortButton('Requests','requests')}</th><th className="px-3 py-3">{sortButton('Errors','errors')}</th><th className="px-3 py-3">{sortButton('Error rate','errorRate')}</th><th className="px-3 py-3">{sortButton('Latest p95','latestP95')}</th><th className="px-3 py-3">{sortButton('Valid spend','validSpend')}</th><th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-[.07em] text-[#77847d]">Attention signal</th></tr></thead>
        <tbody>{sortedServices.map((row, i) => {
          const isPrimary = signalWindowVisible && row.service === attention.primaryDeterioration?.service;
          const isPersistent = signalWindowVisible && row.service === attention.persistentLatency?.service;
          return <tr key={row.service} className={`border-b border-[#f0f2f0] transition hover:bg-[#f8faf8] ${selectedService === row.service ? 'bg-[#f1f8f4]' : ''}`}>
            <td className="px-5 py-3.5"><button onClick={() => setSelectedService(selectedService === row.service ? '' : row.service)} className="flex items-center gap-2.5 text-left"><span className="h-2 w-2 rounded-full" style={{ background: colors[services.indexOf(row.service) % colors.length] }}/><span className="font-semibold text-[#2d3a40] hover:text-[#147a63]">{serviceName(row.service)}</span>{selectedService === row.service && <span className="text-[10px] text-[#6c8173]">selected</span>}</button></td>
            <td className="px-3 py-3.5 text-xs text-[#697770]">{row.region}</td><td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.requests == null ? '—' : number(row.requests)}</td><td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.errors == null ? '—' : number(row.errors)}</td><td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.errorRate == null ? '—' : pct(row.errorRate)}</td><td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.latestP95 == null ? <span className="text-[#929e98">Unavailable</span> : `${number(row.latestP95)} ms`}</td><td className="px-3 py-3.5 font-mono text-xs tabular-nums text-[#45535a]">{row.validSpend == null ? '—' : money(row.validSpend)}</td><td className="px-5 py-3.5">{isPrimary ? <span className="inline-flex items-center gap-1 rounded-full bg-[#fff0e8] px-2 py-1 text-[10px] font-semibold text-[#a75434]">Deterioration candidate<ArrowUpRight size={11}/></span> : isPersistent ? <span className="rounded-full bg-[#f1eef6] px-2 py-1 text-[10px] font-semibold text-[#76648b]">Persistent latency</span> : <span className="text-xs text-[#a0aaa4]">—</span>}</td>
          </tr>;
        })}</tbody></table></div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[11px] text-[#7e8a83] sm:px-6"><span>Click a service row to inspect its metrics and trend. Click it again to clear.</span><span>Spend omits negative and quarantined costs; rate is errors ÷ requests.</span></div>
    </section>

    <div className="mt-5"><QualityPanel quality={quality}/></div>
    <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#e3e8e4] pt-4 text-[11px] text-[#8a958e]"><span>ServicePulse · Historical usage review · {shortDate(firstDate)}–{shortDate(latestDate)}, {latestDate.slice(0, 4)}</span><span>Insights are relative to this dataset; no service objectives or root causes are inferred.</span></footer>
  </main>;
}

function MetricButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-pressed={active} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${active ? 'bg-white text-[#27453a] shadow-[0_1px_4px_rgba(18,42,30,.12)]' : 'text-[#77847d] hover:text-[#34443b]'}`}>{children}</button>;
}

function Kpi({ icon, label, value, detail, accent }: { icon: React.ReactNode; label: string; value: string; detail: string; accent: 'orange' | 'green' | 'blue' }) {
  const tone = { orange: 'bg-[#fff2ea] text-[#b45734]', green: 'bg-[#eaf5ef] text-[#1a7c62]', blue: 'bg-[#edf3f7] text-[#557c94]' }[accent];
  return <article className="rounded-2xl border border-[#e6e9e7] bg-white p-4 shadow-[0_3px_14px_rgba(21,41,31,.025)] sm:p-5"><div className="flex items-center gap-2.5"><span className={`grid h-8 w-8 place-items-center rounded-lg ${tone}`}>{icon}</span><p className="text-xs font-semibold text-[#708078]">{label}</p></div><div className="mt-4 flex items-end justify-between gap-2"><p className="text-[27px] font-semibold leading-none tracking-[-.045em] tabular-nums">{value}</p><ArrowDownRight size={16} className="mb-0.5 text-[#a3ada6]"/></div><p className="mt-2.5 text-[11px] text-[#8a958e]">{detail}</p></article>;
}





