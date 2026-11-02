import { Station, DataAvailability } from '@/types/hydrology';
import { PRELIMINARY_STATIONS } from '@/data/demo/stations';
import { getSupabaseClient } from '@/lib/supabase/client';

interface SupabaseStationRow {
  id: string;
  slug: string;
  name: string;
  institution: string;
  operational_status: string;
  rivers?: { name?: string };
  municipalities?: { name?: string; state?: string };
  station_identifiers?: Array<{ external_code: string; is_primary: boolean }>;
}

/**
 * Camada de serviços de hidrologia conectada ao Supabase PostgreSQL,
 * com fallback robusto e seguro para dados demonstrativos/indisponíveis
 * caso o banco de dados não esteja configurado.
 */
export async function getStations(): Promise<Station[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return PRELIMINARY_STATIONS;
  }

  try {
    const { data, error } = await supabase
      .from('stations')
      .select(`
        id,
        slug,
        name,
        institution,
        operational_status,
        rivers (name),
        municipalities (name, state),
        station_identifiers (external_code, is_primary)
      `)
      .order('name');

    if (error || !data || data.length === 0) {
      return PRELIMINARY_STATIONS;
    }

    // Mapeamento dos registros do Supabase para o tipo Station
    return (data as unknown as SupabaseStationRow[]).map((row) => {
      const primaryId =
        row.station_identifiers?.find((si) => si.is_primary)?.external_code ||
        row.station_identifiers?.[0]?.external_code ||
        '—';
      return {
        id: row.id,
        slug: row.slug,
        code: primaryId,
        name: row.name,
        river: row.rivers?.name || 'Rio Muriaé',
        municipality: row.municipalities?.name || 'Natividade',
        state: row.municipalities?.state || 'RJ',
        institution: row.institution,
        status: (row.operational_status as DataAvailability) || 'unavailable',
        unit: 'cm',
        provenance: 'experimental',
      };
    });
  } catch {
    return PRELIMINARY_STATIONS;
  }
}

export async function getStationBySlug(slug: string): Promise<Station | null> {
  const stations = await getStations();
  const found = stations.find((s) => s.slug === slug);
  return found || null;
}


