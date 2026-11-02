export interface Station {
  id: string;
  slug: string;
  code: string;
  name: string;
  river: string;
  municipality: string;
  state: string;
  latitude?: number;
  longitude?: number;
  institution: string;
  status: string;
  unit: string;
  provenance: string;
  officialReference?: {
    alertLevel?: number;
    floodLevel?: number;
    referenceDatum?: string;
  };
}