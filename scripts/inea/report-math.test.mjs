import { describe, it, expect } from 'vitest';
import { reportMath } from './report-math.mjs';
const tools = reportMath();
const p = (i, value, quality = 'good') => ({ time: i * 900000, value, quality });
describe('Escalas e estatísticas', () => {
  it('escala good padrão e amplitude completa sem mutação', () => {
    const points = [p(0, 370), p(1, 380), p(2, 2500, 'suspect'), p(3, -20, 'suspect')];
    const before = JSON.stringify(points);
    expect(tools.scale(points)).toMatchObject({ low: 369, high: 381, empty: false });
    expect(tools.scale(points).outside).toHaveLength(2);
    expect(tools.scale(points, 'audit').high).toBeGreaterThan(2500);
    expect(tools.scale(points, 'audit').outside).toHaveLength(0);
    expect(tools.scale([p(0, 2500, 'suspect')]).empty).toBe(true);
    expect(JSON.stringify(points)).toBe(before);
  });
  it('taxas não atravessam missing, suspect ou salto temporal', () => {
    const s = tools.statistics([p(0, 370), p(1, 372), p(2, 371), p(3, null, 'missing'), p(4, 900), p(5, 2500, 'suspect'), p(6, 200), p(8, 400)]);
    expect(s.pairs.map(pair => pair.delta)).toEqual([2, -1]);
    expect(s.rise.rate).toBe(8); expect(s.fall.rate).toBe(-4);
    expect(s.classes.good.min).toBe(200); expect(s.classes.good.max).toBe(900);
    expect(s.classes.missing.min).toBeNull(); expect(s.slots).toBe(9);
    expect(tools.statistics([p(0, 1)]).rise).toBeNull();
  });
  it('usa timezone histórico, não offset fixo', () => {
    const t = Date.parse('2020-01-01T00:00:00Z');
    expect(tools.formatTime(t, 'UTC')).toContain('01/01/2020');
    expect(tools.formatTime(t, 'America/Sao_Paulo')).toContain('31/12/2019');
    expect(tools.formatTime(t, 'America/Sao_Paulo')).toContain('21:00');
    expect(tools.formatTime(Date.parse('2018-01-01T03:00:00Z'), 'America/Sao_Paulo')).toContain('01:00');
  });
});
