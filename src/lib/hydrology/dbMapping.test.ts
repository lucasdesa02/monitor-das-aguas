import { describe, it, expect } from 'vitest';
import { getStations, getStationBySlug } from '../services/hydrologyService';

describe('Hydrology Service & Data Mapping (Supabase Fallback)', () => {
  it('returns preliminary stations when Supabase is not configured', async () => {
    const stations = await getStations();
    expect(stations.length).toBeGreaterThan(0);
    expect(stations[0].name).toBeDefined();
  });

  it('finds station by slug correctly', async () => {
    const station = await getStationBySlug('carangola-mg');
    expect(station).not.toBeNull();
    expect(station?.name).toBe('Carangola');
  });

  it('returns null for non-existent station slug', async () => {
    const station = await getStationBySlug('estacao-inexistente');
    expect(station).toBeNull();
  });
});


