export interface FloodEventProperties {
  event_id: string;
  event_type: 'observed' | 'scenario';
  date?: string;
  return_period?: number;
  source_study: string;
  methodology: string;
  peak_flow?: number;
  water_level_max?: number;
  verified: boolean;
  notes?: string;
}

export interface FloodEventFeature {
  type: 'Feature';
  properties: FloodEventProperties;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface FloodEventGeoJSON {
  type: 'FeatureCollection';
  features: FloodEventFeature[];
}

export async function fetchFloodEventsCarangola(): Promise<FloodEventGeoJSON | null> {
  try {
    const response = await fetch('/flood_events_carangola.geojson');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Failed to fetch flood events:', error);
    return null;
  }
}