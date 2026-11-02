import { describe, it, expect } from 'vitest';
import {
  calculateVariation,
  calculateHourlyRate,
  convertLevelUnit,
  formatValue,
  validateTimestamp,
} from './calculations';

describe('Hydrology Calculation Functions', () => {
  it('calculates positive variation correctly', () => {
    const res = calculateVariation(250, 230);
    expect(res.value).toBe(20);
    expect(res.formatted).toBe('+20 cm');
    expect(res.status).toBe('success');
  });

  it('calculates negative variation correctly', () => {
    const res = calculateVariation(210, 240);
    expect(res.value).toBe(-30);
    expect(res.formatted).toBe('-30 cm');
    expect(res.status).toBe('success');
  });

  it('calculates zero variation correctly', () => {
    const res = calculateVariation(220, 220);
    expect(res.value).toBe(0);
    expect(res.formatted).toBe('0 cm');
    expect(res.status).toBe('success');
  });

  it('handles missing data in variation calculation', () => {
    const res1 = calculateVariation(null, 220);
    expect(res1.value).toBeNull();
    expect(res1.formatted).toBe('—');
    expect(res1.status).toBe('insufficient_data');

    const res2 = calculateVariation(220, null);
    expect(res2.value).toBeNull();
    expect(res2.status).toBe('insufficient_data');
  });

  it('calculates hourly rate correctly', () => {
    const res = calculateHourlyRate(240, 220, 2);
    expect(res.value).toBe(10);
    expect(res.formatted).toBe('+10 cm/h');
    expect(res.status).toBe('success');
  });

  it('handles invalid time interval in hourly rate', () => {
    const res = calculateHourlyRate(240, 220, 0);
    expect(res.value).toBeNull();
    expect(res.status).toBe('insufficient_data');
  });

  it('converts units correctly', () => {
    expect(convertLevelUnit(250, 'cm', 'm')).toBe(2.5);
    expect(convertLevelUnit(2.5, 'm', 'cm')).toBe(250);
    expect(convertLevelUnit(100, 'cm', 'cm')).toBe(100);
    expect(convertLevelUnit(null, 'cm', 'm')).toBeNull();
  });

  it('formats values safely without NaN/Infinity', () => {
    expect(formatValue(150, 'cm')).toBe('150 cm');
    expect(formatValue(null, 'cm')).toBe('—');
    expect(formatValue(NaN, 'cm')).toBe('—');
    expect(formatValue(Infinity, 'cm')).toBe('—');
  });

  it('validates ISO timestamps correctly', () => {
    expect(validateTimestamp('2026-10-29T12:00:00Z')).toBe(true);
    expect(validateTimestamp('invalid-date')).toBe(false);
  });
});

