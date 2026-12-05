import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('dashboard data quality interaction contract', () => {
  it('exposes an accessible collapsed/expanded findings toggle', () => {
    const source = readFileSync(new URL('../components/dashboard.tsx', import.meta.url), 'utf8');
    expect(source).toContain('aria-expanded={expanded}');
    expect(source).toContain("{expanded ? 'Hide evidence' : 'View source evidence'}");
    expect(source).toContain('id="quality-findings"');
    expect(source).toContain('aria-label="Data quality evidence"');
  });

  it('lists every overlapping coverage condition rather than only the primary label', () => {
    const source = readFileSync(new URL('../components/dashboard.tsx', import.meta.url), 'utf8');
    expect(source).toContain('conflictDays > 0 ?');
    expect(source).toContain('missingDays > 0 ?');
    expect(source).toContain('latestIsStale ?');
    expect(source).toContain('provisionalErrors > 0 ?');
    expect(source).toContain('row.coverageFindings.map');
  });

  it('requires every fleet comparison to be known before declaring the fleet data sufficient', () => {
    const source = readFileSync(new URL('../components/dashboard.tsx', import.meta.url), 'utf8');
    expect(source).toContain("serviceAttention.comparisons.length > 0 && serviceAttention.comparisons.every((item) => item.status !== 'unknown')");
  });
  it('keeps the quality panel separate from service health language', () => {
    const source = readFileSync(new URL('../components/dashboard.tsx', import.meta.url), 'utf8');
    expect(source).toContain('Data quality evidence');
    expect(source).toContain('Detailed evidence is kept here so operational summaries do not repeat it.');
    expect(source).not.toContain('data-quality issues in the supplied source');
  });

  it('shows the count of unknown services in the operational attention badge', () => {
    const source = readFileSync(new URL('../components/dashboard.tsx', import.meta.url), 'utf8');
    expect(source).toContain("unknownServiceCount > 0 ?");
    expect(source).toContain("${unknownServiceCount} unknown");
    expect(source).toContain("${unknownServiceCount} service(s) have insufficient observations; health remains Unknown.");
  });

  it('uses the priority actions panel as the sole per-service alert breakdown', () => {
    const source = readFileSync(new URL('../components/dashboard.tsx', import.meta.url), 'utf8');
    expect(source).toContain('One actionable entry per service');
    expect(source).toContain('aria-labelledby="focus-title"');
    expect(source).toContain('>Priority actions</h2>');
    expect(source).not.toContain('label="Services needing attention"');
    expect(source).toContain('!attentionSignals.some((item) => item.service === persistent.service)');
    expect(source).toContain('Coverage states:</strong>');
  });

});
