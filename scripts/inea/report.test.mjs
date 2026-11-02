import { reportMath } from './report-math.mjs';
import { runInNewContext } from 'node:vm';

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateReport, renderReport, goodSegments } from './report-core.mjs';
import { assertOutsideWorkspace, generateReport } from './generate-report.mjs';
import { STATION, PROVIDER, START } from './import-core.mjs';

// Fixtures sintéticas: não consultar nem exportar medições privadas nos testes.
const fixture = () => Array.from({ length: 192 }, (_, i) => {
  const quality = i < 171 ? 'good' : i < 184 ? 'suspect' : 'missing';
  return { station_id: STATION, provider_id: PROVIDER, observed_at: new Date(Date.parse(START) + i * 900000).toISOString(), raw_value: quality === 'missing' ? null : 3.78, raw_unit: 'm', standardized_value: quality === 'missing' ? null : 378, quality, provenance: 'official', reference_datum: null, validation_state: 'pending', is_published: false };
});
const code = readFileSync(new URL('./report-browser.js', import.meta.url), 'utf8');
describe('Relatório privado offline', () => {
  it('valida contagens, conversão e whitelist sem metadados', () => {
    const rows = fixture(); rows[0].metadata = { credential: 'SEGREDO_EQUIPAMENTO' };
    const result = validateReport(rows);
    expect(result.counts).toEqual({ good: 171, suspect: 13, missing: 8 });
    expect(result.points.filter(p => p.value === null)).toHaveLength(8);
    expect(result.points.filter(p => p.quality === 'suspect')).toHaveLength(13);
    const html = renderReport(rows, code);
    expect(html).not.toContain('SEGREDO_EQUIPAMENTO');
    expect(html).not.toContain(STATION);
    expect(html).toContain("connect-src 'none'");
    expect(html).not.toMatch(/<script[^>]+src=|<link|sb_secret_|supabase\.co/);
  });
  it('rejeita registros ausentes, duplicados, publicados e conversão errada', () => {
    expect(() => validateReport(fixture().slice(1))).toThrow();
    for (const change of [{ standardized_value: 3.78 }, { is_published: true }, { validation_state: 'validated' }, { quality: 'invalid' }, { observed_at: START.replace('00:00:00', '00:15:00') }]) {
      const rows = fixture(); Object.assign(rows[0], change);
      expect(() => validateReport(rows)).toThrow();
    }
  });
  it('preserva cm e interrompe segmentos em missing e suspect', () => {
    const rows = fixture(); rows[0].raw_unit = 'cm'; rows[0].raw_value = 378;
    expect(validateReport(rows).points[0].value).toBe(378);
    const points = [{ time: 0, quality: 'good' }, { time: 900000, quality: 'missing' }, { time: 1800000, quality: 'good' }, { time: 2700000, quality: 'suspect' }, { time: 3600000, quality: 'good' }];
    expect(goodSegments(points).map(s => s.length)).toEqual([1, 1, 1]);
    expect(code).toContain("previous = p.quality === 'good' ? p : null");
    expect(code).toContain('previous = null; return;');
    expect(code).toContain("'polygon'");
  });
  it('bloqueia geração sem segredo e saída no workspace', async () => {
    await expect(generateReport({})).rejects.toThrow();
    expect(() => assertOutsideWorkspace(process.cwd())).toThrow();
  });
});


it('executa gráfico offline e troca modo/fuso/intervalo preservando 192 observações', () => {
  class Element {
    constructor() { this.value = ''; this.children = []; this.events = {}; this.textContent = ''; }
    setAttribute(k, v) { this[k] = v; }
    appendChild(el) { this.children.push(el); }
    replaceChildren() { this.children = []; }
    addEventListener(k, fn) { this.events[k] = fn; }
  }
  const elements = {};
  const document = { getElementById: id => elements[id] ||= new Element(), createElement: () => new Element(), createElementNS: () => new Element() };
  for (const [id, value] of Object.entries({ start: '0', end: '191', mode: 'observed', zone: 'America/Sao_Paulo' })) document.getElementById(id).value = value;
  const rows = fixture(); rows[171].raw_value = 25; rows[171].standardized_value = 2500;
  const before = JSON.stringify(rows);
  const { points } = validateReport(rows);
  expect(reportMath().statistics(points).durationHours).toBe(48);
  expect(reportMath().statistics(points).coverage).toBeCloseTo(184 / 192 * 100);
  document.getElementById('series').textContent = JSON.stringify(points);
  runInNewContext(`const reportTools = (${reportMath.toString()})();\n${code}`, { document, Intl });
  expect(elements.readings.children).toHaveLength(192);
  expect(elements['scale-note'].textContent).toContain('1 suspeitos fora');
  elements.mode.value = 'audit'; elements.mode.events.input();
  expect(elements['scale-note'].textContent).toContain('0 suspeitos fora');
  elements.zone.value = 'UTC'; elements.zone.events.input();
  expect(elements['time-heading'].textContent).toContain('UTC');
  elements.window.value = '1'; elements.window.events.change();
  expect(elements.readings.children).toHaveLength(4);
  elements.reset.events.click(); expect(elements.readings.children).toHaveLength(192);
  expect(JSON.stringify(rows)).toBe(before);
});
