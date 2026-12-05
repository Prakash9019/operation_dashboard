# ServicePulse

A single-page operations morning dashboard for reviewing reliability, latency, reported spend, and data quality across the supplied October 2026 service dataset.

## Start locally
```bash
npm install
npm run dev
``
Run `npm test` for processing tests, `npm run build` for a production build, and `npm start` to serve the build.

## Dashboard
- Operational attention banner with evidence-backed deterioration and persistent-latency signals.
- Three KPIs: services needing attention, request-weighted error rate, and average **reported** daily spend with valid-cost coverage.
- Service and inclusive date filters. Selecting a service updates the table, selected-service metrics, and trend chart.
- Daily error-rate or p95 trend. Missing service-days and null latency are represented as explicit gaps.
- Service table distinguishes observed values, missing observations, stale latest observations, and conflicted service-days.
- Expandable data-quality findings.

## Data quality and handling
The source has 241 rows, eight service identifiers, and 30 dates. The pipeline:
- Removes one exact duplicate Payments API row on October 12.
- Quarantines both conflicting normalized Payments API rows on October 19; it does not guess whether the suspicious row belongs to Web Gateway.
- Distinguishes the conflicted Payments API day from the genuinely missing Web Gateway day on October 19.
- Preserves null p95 (Media Resize October 5, Auth API October 15) while retaining traffic and errors.
- Excludes Search's negative October 9 cost from spend only.
- Flags records where errors exceed requests without silently rewriting them.
- Validates actual calendar dates and sorts usable records chronologically.

## Metric semantics
- Error rate = sum(errors) / sum(requests); rates are request-weighted.
- Daily p95 values are never combined into a fabricated multi-day p95.
- Latency comparisons use descriptive daily p95 summaries and disclose observation counts.
- Spend KPIs say **reported** because missing or invalid costs mean source coverage is not complete.
- Coverage distinguishes observed, missing and conflicted service-days. Unresolved conflicts are not silently treated as missing.
- A latest reading older than the selected end date is shown as stale.

## Insight rules
For the fixed comparison windows October 17–23 and October 24–30:
- High priority requires both error rate at least 2× baseline and above 1%, plus mean daily p95 up at least 50%.
- Watch requires either deterioration signal.
- Insufficient observations produce Unknown, not Healthy.
- Persistent latency requires at least 70% of the 30 expected daily latency observations and ranks services by observed mean daily p95, excluding the leading deterioration candidate.
These are transparent dataset-relative heuristics, not SLO violations or root-cause diagnoses. The UI explains when fixed comparison windows are outside the selected date range.

## Limitations
The dataset does not contain SLOs, saturation, deployment history, dependency traces, cost invoices, or service ownership. Insights are bounded by the supplied 30-day sample. The app is a static-dataset take-home; the server page loads JSON directly and no separate API route is necessary for the current scope.

## Tests
Tests cover exact duplicate removal, conflict quarantine, calendar validation, missing/null gaps, negative cost handling, request-weighted error rate, attention thresholds, insufficient coverage, spend coverage and filtering.
