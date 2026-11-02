export type DataQuality = 'good' | 'suspect' | 'missing' | 'invalid' | 'demo';

export type DataAvailability = 'available' | 'unavailable' | 'outdated' | 'demo';

export type DataProvenance = 'official' | 'experimental' | 'demonstrative';

export interface River {
  id: string;
  name: string;
  basin: string;
  priority: boolean;
}

export interface Municipality {
  name: string;
  state: string;
  priority: boolean;
}

export interface DataProvider {
  id: string;
  name: string;
  url: string;
  description: string;
}

export interface Station {
  id: string;
  slug: string;
  code: string; // Código preliminar
  name: string;
  river: string;
  municipality: string;
  state: string;
  latitude?: number;
  longitude?: number;
  institution: string;
  status: DataAvailability;
  lastObservationTime?: string;
  currentLevel?: number; // em cm ou metros
  currentFlow?: number; // m3/s
  unit: string;
  provenance: DataProvenance;
  officialReference?: {
    alertLevel?: number;
    floodLevel?: number;
    referenceDatum?: string;
  };
}

export interface WaterLevelObservation {
  stationId: string;
  timestamp: string;
  receivedAt: string;
  unit: string;
  rawValue: number | null;
  standardizedValue: number | null; // Nível normalizado em centímetros; rawValue permanece na unidade original.
  quality: DataQuality;
  provenance: DataProvenance;
}

export interface RainfallObservation {
  stationId: string;
  timestamp: string;
  value: number | null;
  unit: string;
  quality: DataQuality;
  provenance: DataProvenance;
}

export interface TimeSeriesDataPoint {
  timestamp: string;
  dateStr: string;
  value: number;
  unit: string;
  provenance: 'demonstrative';
}
