# ServicePulse

A single-page operations morning dashboard for reviewing reliability, latency, service spend, and data quality across the supplied October 2026 service dataset.

## Start locally

```bash
npm install
npm run dev
```

Open the local URL printed by Next.js. The production commands are `npm run build` and `npm start`; run the processing suite with `npm test`.

## Dashboard

- Operational attention banner with the Search comparison and a Reports latency concern.
- Three KPIs: services needing attention, request-weighted error rate, and average daily valid spend.
- Service and inclusive date filters. The service table remains a full eight-service view by default; selecting a row updates the selected-service metrics and trend chart.
- One trend chart with error-rate and daily p95 views. The p95 view plots each service's daily reported p95 separately.
- A data-quality summary with expandable record-level detail.

## Processing and data-quality decisions

The JSON contains 241 raw rows covering October 1–30, 2026 and eight normalized service identifiers. The processing layer validates required fields, normalizes service names, and sorts usable rows by date and service.

- **Exact duplicate:** one identical Payments API row on October 12 is removed.
- **Conflict:** the two October 19 Payments API rows collide after service-name normalization. Both are quarantined from aggregates; neither is selected or merged.
- **Missing service-day:** Web Gateway has no October 19 row. This remains unknown and is never treated as zero traffic.
- **Missing latency:** the two null p95 values (Media Resize on October 5 and Auth API on October 15) do not participate in latency calculations. Their requests and errors remain included.
- **Invalid cost:** Search's −$130.28 on October 9 remains visible in the source record but is excluded from cost totals and averages.

After removing the exact duplicate and quarantining both conflicting rows, 238 rows remain in operational aggregates. Error rate is always `sum(errors) / sum(requests)`. Invalid costs are omitted. The full clean dataset contains 44,133,921 requests and 167,073 errors (0.37856% weighted error rate), with $16,616.27 of valid spend across 30 reported days ($553.88 average daily spend).

## Insight method and verified comparison

No SLOs or absolute alert thresholds are supplied. Service review signals use relative ranking over the fixed adjacent comparison windows in the plan: October 17–23 versus October 24–30. The leading deterioration candidate is the service with the strongest combined relative movement in weighted error rate and mean available daily p95; the persistent-latency label is the highest mean observed daily p95 outside that candidate. These are dataset-relative review cues, not service health states or SLO violations. The comparison signals appear when the selected date range includes both windows.

Search's calculated comparison is:

| Window | Weighted error rate | Mean available daily p95 |
| --- | ---: | ---: |
| Oct 17–23 | 0.8405% | 330.86 ms |
| Oct 24–30 | 2.6951% | 1,058.71 ms |

Search has the highest observed p95 on October 30 at 1,389 ms (9,911 errors / 276,439 requests). Reports ranks as the persistent latency concern, with a 1,022 ms p95 on October 30. Investigation prompts are suggestions only; the dataset does not identify root causes.

## Additional plan checks

The embedded source plan's separate first-week-to-final-week Search check also matches the data: October 1–7 is 0.6278% weighted errors and 238.71 ms mean available daily p95; October 24–30 is 2.6951% and 1,058.71 ms. These comparisons use means of available daily p95 values only as descriptive means. Media Resize's available p95 values average 402.67 ms on October 1–7 (six observations because October 5 is null) and 440.00 ms on October 24–30; its October 30 p95 is 431 ms. Reports' recorded daily p95 ranges from 810 to 1,032 ms across the month, with 1,022 ms on October 30.

## Limitations

- Daily p95 percentiles cannot be combined into a mathematically valid multi-day p95 without raw latency distributions or histogram buckets. The dashboard never labels their mean as an aggregate p95.
- Missing service-days and null latency are unknown observations, not zeroes.
- The dataset has no saturation, capacity, deployment, dependency, ownership, or SLO data. None is inferred.
- Insight rankings are descriptive and limited to this 30-day sample; they are not predictive or contractual alerts.

## Project files

- `src/lib/service-data.ts` — validation, normalization, conflict quarantine, aggregation, filtering, and insight ranking.
- `src/components/dashboard.tsx` — dashboard interface and interactions.
- `src/app` — Next.js App Router entry points and styling.
- `src/lib/service-data.test.ts` — processing, data-quality, filtering, and insight tests.
- `docs/superpowers/plans/2026-12-04-servicepulse.md` — implementation checklist.


