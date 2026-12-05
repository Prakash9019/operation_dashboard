# ServicePulse

A single-page operations morning dashboard for reviewing reliability, latency, reported spend, and data quality across the supplied October 2026 service dataset.

## Start locally

```bash
npm install
npm run dev
```

For copy/paste development, test, production and troubleshooting commands, see the [local runbook](RUNBOOK.md).

Run `npm test` for processing tests, `npm run build` for a production build, and `npm start` to serve the build.

## Dashboard
- Operational attention banner with threshold-based deterioration signals.
- Three KPIs: services needing attention, request-weighted error rate, and average reported daily spend with valid-cost coverage.
- Service and inclusive date filters. Service selection updates the displayed insight scope, metrics, service table and trend chart.
- Quick ranges for the last 7, 14, or 30 available calendar days, a Clear filters action, and a count of services with records in the selected range.
- Separate service-health assessment (high/watch/no alert trigger/unknown) and data-coverage state (observed/stale/incomplete/conflicted/latency missing/no data).
- Expandable alert-rule explanation and an explicit comparison-window note next to the KPIs.
- Daily error-rate or p95 trend with explicit gaps for missing service-days and null latency.
- Service table distinguishes observed, missing, stale/incomplete, latency-unavailable and conflicted coverage.
- Expandable data-quality findings with grouped issue types, source-row context, and explicit metric handling.
- Coverage rows retain one primary label while listing simultaneous conflicts, missing days, stale observations, null latency and provisional error-count findings.
- Coverage rows retain one primary label while listing simultaneous conflicts, missing days, stale observations, null latency and provisional error-count findings.

## Data quality and handling
The source has 241 rows, eight normalized service identifiers and 30 dates. Names are trimmed and lowercased before grouping.
- Removes one exact duplicate Payments API row on October 12.
- Quarantines both conflicting normalized Payments API rows on October 19; neither is reassigned to Web Gateway.
- Payments API has 32 source rows: one exact duplicate is removed and both October 19 conflict rows are quarantined, leaving 29 usable observations. The two conflicting rows are not resolved by selecting one record for the `(date, service)` key.
- Distinguishes the conflicted Payments API service-day from the missing Web Gateway service-day on October 19.
- Preserves null p95 (Media Resize October 5, Auth API October 15) while retaining traffic and errors.
- Excludes Search's negative October 9 cost from spend only.
- Integer and decimal JSON cost values are both handled as JavaScript numbers; values are explicitly normalized with `Number()` during record loading.
- Flags errors greater than requests without silently correcting them.
- Validates calendar dates and sorts usable records chronologically.

## Metric semantics
- Error rate = sum(errors) / sum(requests); rates are request-weighted.
- Daily p95 values are never combined into a fabricated multi-day p95.
- Latency comparisons disclose daily observation counts and use descriptive daily p95 summaries.
- Spend is reported spend, not guaranteed complete expenditure; the dashboard shows valid cost-row coverage.
- Unresolved conflicted service-days are not silently treated as missing.
- Latest observations older than the selected end date are labelled stale/incomplete.

## Insight rules
The supplied dataset is compared over October 17–23 versus October 24–30. For later datasets, the comparison windows are derived from the latest available date as the preceding and most recent seven calendar days; users see the actual dates beside the KPIs.
- High priority requires both error rate at least 2× baseline and above 1%, plus median observed daily p95 up at least 50%.
- Watch requires either deterioration signal.
- Insufficient observations produce Unknown, not Healthy.
- A comparison needs at least five of seven service-day observations and four non-null daily p95 values in each window. Persistent-latency ranking requires at least 70% of the expected daily p95 observations.
- Thresholds are explicit configurable heuristics, not SLO violations or root-cause diagnoses.
- When the selected range does not include both comparison windows, the UI says the comparison is unavailable rather than implying all clear.
- Rows where errors exceed requests remain in the weighted rate because the source gives no correction rule. The rate is visibly marked provisional for affected selections and those rows are called out for reconciliation.
- Persistent latency is the median of observed daily p95 measurements across the sample. It is a descriptive concern, not an aggregated p95 or proof of violating an objective; no latency objective was supplied.

## Limitations
The source has no SLOs, saturation, deployment history, dependency traces, cost invoices or service ownership. Insights are limited to the supplied historical sample. This take-home loads the supplied JSON in the Next.js server page; a separate API route is not required for the static dataset.

## Tests and CI
`npm test` runs the Vitest data-integrity suite and an accessible-markup contract test for the expandable data-quality panel. `npm run build` verifies the production Next.js build. GitHub Actions runs both commands for pull requests and pushes to `main`.


## Service health and data coverage labels in the service table

Service health and data coverage answer different questions. Health is based on the configured comparison thresholds and may be Unknown if the windows lack enough data. Data coverage describes completeness and freshness for the selected reporting period; it is not an uptime or SLO health state:
- **Observed:** every selected day has a usable row and the latest p95 is present.
- **Stale:** the latest usable row is earlier than the selected end date.
- **Incomplete:** at least one selected service-day has no usable row, while the latest row is on the selected end date.
- **Conflicted:** multiple different rows share a service/date key and are quarantined from aggregates.
- **Latency missing:** a row exists but its p95 field is null.
- **No data:** no usable rows exist for the service in the selected range.

Each row reports observed-day coverage and the latest available observation date. The primary coverage label remains concise, while additional findings list overlapping conditions (conflicts, missing service-days, stale latest observation, null latest p95 and provisional error counts) instead of hiding them behind the primary label.
