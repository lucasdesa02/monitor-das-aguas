export interface VulnerableLocation {
  id: string;
  municipality: string;
  neighborhood: string;
  streetOrSegment: string;
  occurrenceType: 'inundação' | 'alagamento' | 'deslizamento' | 'erosão marginal';
  historicalReferenceDate?: string;
  documentSource: string;
  documentUrl: string;
  associatedStationId?: string;
  referenceDatum?: string;
  validationStatus: 'documented' | 'preliminary_susceptibility' | 'pending_field_survey';
  notes: string;
}

export const VULNERABLE_LOCATIONS_CATALOG: VulnerableLocation[] = [
  {
    id: 'natividade-centro-suscetibilidade',
    municipality: 'Natividade',
    neighborhood: 'Centro / Margens do Rio Carangola',
    streetOrSegment: 'Áreas ribeirinhas centrais',
    occurrenceType: 'inundação',
    documentSource: 'Carta de Suscetibilidade a Movimentos Gravitacionais de Massa e Inundações — SGB/CPRM (2020)',
    documentUrl: 'https://rigeo.sgb.gov.br/items/ffc7db3c-b897-4b27-aa8a-28594d0d70d7',
    associatedStationId: 'natividade-rj',
    validationStatus: 'preliminary_susceptibility',
    notes: 'A carta de suscetibilidade indica áreas propensas a inundações, sem determinar horários exatos de atingimento.',
  },
  {
    id: 'carangola-risco-cartografia',
    municipality: 'Carangola',
    neighborhood: 'Diversos Bairros Ribeirinhos',
    streetOrSegment: 'Trechos marginais ao longo do Rio Carangola',
    occurrenceType: 'inundação',
    documentSource: 'Cartografia de Risco de Carangola — SGB (2026)',
    documentUrl: 'https://rigeo.sgb.gov.br/items/4960e65c-7f48-4c1f-83be-15012baa979a',
    associatedStationId: 'carangola-mg',
    validationStatus: 'documented',
    notes: 'Levantamento cartográfico de áreas de risco a eventos hidrológicos críticos.',
  },
];
