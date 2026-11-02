export interface NatividadeFloodProperties {
  id: string;
  name: string;
  year: number;
  source: string;
  methodology: string;
  verified: boolean;
}

export interface NatividadeFloodFeature {
  type: 'Feature';
  properties: NatividadeFloodProperties;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface NatividadeFloodGeoJSON {
  type: 'FeatureCollection';
  features: NatividadeFloodFeature[];
}

export async function fetchNatividadeFloodExtent(): Promise<NatividadeFloodGeoJSON | null> {
  try {
    const response = await fetch('/natividade_flood_extent.geojson');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('Failed to fetch Natividade flood extent:', error);
    return null;
  }
}