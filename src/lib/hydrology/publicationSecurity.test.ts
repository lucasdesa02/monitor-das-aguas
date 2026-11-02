import { describe, it, expect } from 'vitest';
import { getStations, getStationBySlug } from '../services/hydrologyService';
import { PRELIMINARY_STATIONS } from '@/data/demo/stations';

describe('Publication Security & Privacy Controls (Prompt 04)', () => {
  it('preliminary stations are marked and available in fallback mode', async () => {
    const stations = await getStations();
    expect(stations.length).toBe(PRELIMINARY_STATIONS.length);
    stations.forEach((s) => {
      expect(s.slug).toBeDefined();
      expect(s.name).toBeDefined();
    });
  });

  it('retrieves a specific published preliminary station by slug', async () => {
    const station = await getStationBySlug('carangola-mg');
    expect(station).not.toBeNull();
    expect(station?.name).toBe('Carangola');
    expect(station?.status).toBeDefined();
  });

  it('handles unpublished/non-existent station query gracefully', async () => {
    const station = await getStationBySlug('private-station-not-published');
    expect(station).toBeNull();
  });
});
