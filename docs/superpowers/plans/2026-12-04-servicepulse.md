# ServicePulse Implementation Plan

**Goal:** Build a compact single-page Operations Morning Dashboard from the supplied service data.

**Architecture:** A Next.js server page loads and normalizes the JSON through a pure TypeScript data layer, then passes clean records and data-quality findings to one interactive client dashboard. Vitest covers the transformation and insight rules.

**Tech stack:** Next.js App Router, TypeScript, Tailwind CSS, Recharts, Lucide, Vitest.

**Spec:** `assignment_docs.txt` (the embedded “Complete PLAN.md”) plus the user's explicit requirements. The user-requested Next.js stack takes precedence over the source plan's Vite/Express suggestion.

## Global constraints

- Use all eight services and only supplied data.
- Remove the exact October 12 duplicate; quarantine both normalized Payments API rows on October 19.
- Keep valid traffic and errors when p95 is null; omit negative costs only from cost totals.
- Sort by date; preserve missing service-days as unknown.
- Calculate rates as total errors / total requests.
- Never report a multi-day p95 from daily p95 values.
- Compare October 17–23 against October 24–30.
- Do not invent SLOs, root causes, thresholds, or service health states.
- Keep a one-command startup and avoid unrelated infrastructure.

## Review focus

- Conflicting normalized keys quarantine both rows.
- Exact duplicates are removed without dropping distinct rows.
- Missing p95 and negative cost do not erase valid request/error data.
- Missing days remain absent rather than zero-valued.
- Service and date filters update the displayed metrics and trend.

---

### Task 1: Data processing and insights

**Files:** `src/lib/service-data.ts`, `src/lib/service-data.test.ts`, `vitest.config.ts`, `package.json`.

- [x] Write and run failing tests for exact deduplication, conflicts, normalization, null latency, negative costs, weighted error rate, chronological ordering, missing service-day detection, Search comparison, service/date filters, and Search/Reports insight ranking.
- [x] Implement typed validation, normalization, sorting, aggregation, filtering, data-quality reporting, and deterministic relative insight ranking.
- [x] Run the full Vitest suite successfully.

### Task 2: App setup

**Files:** `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/components/dashboard.tsx`, Next/Tailwind config.

- [x] Add the minimal App Router setup. The server page imports the JSON and passes processed data to the client dashboard; no separate API route is needed for this static supplied dataset.
- [x] Build the attention banner, three KPIs, eight-service table, one error-rate/p95 toggle chart, service/date filters, selected-service view, and data-quality summary.
- [x] Verify filters and the chart in the production browser; keep missing values unavailable rather than zero.

### Task 3: Documentation and verification

**Files:** `README.md`.

- [x] Document startup, data-quality decisions, calculations, comparison windows, and limitations.
- [x] Run tests and a production build.
- [x] Compare displayed values and expanded quality details with `service-usage.json`.
