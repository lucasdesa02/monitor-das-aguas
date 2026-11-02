import { describe, it, expect } from 'vitest';
import { analyzeTrend, ObservationPoint } from './trends';

describe('Hydrology Trend Analysis Module', () => {
  it('detects rising trend correctly', () => {
    const obs: ObservationPoint[] = [
      { timestamp: '2026-10-29T10:00:00Z', value: 200, quality: 'good', provenance: 'experimental' },
      { timestamp: '2026-10-29T11:00:00Z', value: 215, quality: 'good', provenance: 'experimental' },
    ];
    const res = analyzeTrend(obs);
    expect(res.direction).toBe('rising');
    expect(res.rateCmPerHour).toBe(15);
    expect(res.formattedRate).toBe('+15 cm/h');
    expect(res.status).toBe('success');
  });

  it('detects falling trend correctly', () => {
    const obs: ObservationPoint[] = [
      { timestamp: '2026-10-29T10:00:00Z', value: 250, quality: 'good', provenance: 'experimental' },
      { timestamp: '2026-10-29T12:00:00Z', value: 230, quality: 'good', provenance: 'experimental' },
    ];
    const res = analyzeTrend(obs);
    expect(res.direction).toBe('falling');
    expect(res.rateCmPerHour).toBe(-10);
    expect(res.formattedRate).toBe('-10 cm/h');
    expect(res.status).toBe('success');
  });

  it('detects stable trend within tolerance', () => {
    const obs: ObservationPoint[] = [
      { timestamp: '2026-10-29T10:00:00Z', value: 200, quality: 'good', provenance: 'experimental' },
      { timestamp: '2026-10-29T11:00:00Z', value: 200.5, quality: 'good', provenance: 'experimental' },
    ];
    const res = analyzeTrend(obs, 1.0);
    expect(res.direction).toBe('stable');
    expect(res.rateCmPerHour).toBe(0.5);
    expect(res.status).toBe('success');
  });

  it('handles insufficient data', () => {
    const obs: ObservationPoint[] = [
      { timestamp: '2026-10-29T10:00:00Z', value: 200, quality: 'good', provenance: 'experimental' },
    ];
    const res = analyzeTrend(obs);
    expect(res.direction).toBe('insufficient_data');
    expect(res.status).toBe('insufficient_data');
  });

  it('handles missing or invalid quality values', () => {
    const obs: ObservationPoint[] = [
      { timestamp: '2026-10-29T10:00:00Z', value: 200, quality: 'missing', provenance: 'experimental' },
      { timestamp: '2026-10-29T11:00:00Z', value: 215, quality: 'good', provenance: 'experimental' },
    ];
    const res = analyzeTrend(obs);
    expect(res.direction).toBe('insufficient_data');
    expect(res.status).toBe('insufficient_data');
  });
});
