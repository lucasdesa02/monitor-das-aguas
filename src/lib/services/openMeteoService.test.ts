import { describe, it, expect } from 'vitest';
import { getOpenMeteoForecast, MUNICIPIOS_METEO } from './openMeteoService';

describe('Open-Meteo Service Integration (Prompt 05)', () => {
  it('contains valid municipality coordinates for priority locations', () => {
    expect(MUNICIPIOS_METEO.length).toBe(3);
    const natividade = MUNICIPIOS_METEO.find((m) => m.slug === 'natividade');
    expect(natividade).toBeDefined();
    expect(natividade?.latitude).toBe(-21.0422);
    expect(natividade?.longitude).toBe(-41.9728);
  });

  it('fetches forecast successfully or handles network/offline gracefully', async () => {
    const forecast = await getOpenMeteoForecast('natividade');
    expect(forecast).toBeDefined();
    expect(forecast.municipality).toBe('Natividade');
    expect(forecast.state).toBe('RJ');
    expect(forecast.source).toContain('Open-Meteo');
    expect(forecast.accumulated).toBeDefined();
    expect(typeof forecast.accumulated.next24h).toBe('number');
  });
});
