import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { reportMath } from './report-math.mjs';
import { prepareAudit } from './import-core.mjs';
const tools = reportMath();
const p = (i, value, quality = 'good') => ({ time: i * 900000, value, quality });
const baseline = () => Array.from({ length: 8 }, (_, i) => p(i, 370));
describe('Sinalização contextual sem reclassificação', () => {
  it.each(['missing', 'suspect'])('detecta desvio após %s sem calcular taxa sobre incerteza', quality => {
    const points = [...baseline(), p(8, quality === 'missing' ? null : 2400, quality), p(9, 1139)];
    const before = JSON.stringify(points);
    expect(tools.contextualFlags(points)).toHaveLength(1);
    expect(tools.statistics(points).pairs.some(pair => pair.to === points.at(-1).time)).toBe(false);
    expect(JSON.stringify(points)).toBe(before);
    expect(tools.scale(points).high).toBeGreaterThan(1139);
  });
  it('detecta descontinuidade explícita e preserva leituras normais após lacuna', () => {
    expect(tools.contextualFlags([...baseline(), p(10, 1139)])).toHaveLength(1);
    expect(tools.contextualFlags([...baseline(), p(8, null, 'missing'), p(9, 371)])).toHaveLength(0);
    expect(tools.contextualFlags([p(0, 1139)])).toHaveLength(0);
    expect(tools.contextualFlags(baseline())).toHaveLength(0);
  });
  it('detecta caso auditado e preserva os 192 registros e classificações', () => {
    const buffer = readFileSync(new URL('../../data/processed/audit_48h_2020.csv', import.meta.url));
    const audit = prepareAudit(buffer);
    const before = JSON.stringify(audit);
    const points = audit.rows.map(r => ({ time: Date.parse(r.observed_at), value: r.standardized_value, quality: r.quality }));
    const flags = tools.contextualFlags(points);
    expect(flags).toHaveLength(1);
    expect(new Date(flags[0].time).toISOString()).toBe('2020-01-02T22:00:00.000Z');
    expect(audit.counts).toEqual({ good: 171, suspect: 13, missing: 8 });
    expect(audit.rows).toHaveLength(192);
    expect(JSON.stringify(audit)).toBe(before);
  });
});
