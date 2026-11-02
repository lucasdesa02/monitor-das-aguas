export interface FloodQuota {
  stationId: string;
  stationName: string;
  municipality: string;
  state: string;
  river: string;
  attentionLevelCm: number;
  alertLevelCm: number;
  floodLevelCm: number;
  referenceDatum: string;
  documentSource: string;
  documentYear: number;
  validityStatus: 'valid' | 'preliminary' | 'pending_verification';
}

export const SGB_2025_FLOOD_QUOTAS: FloodQuota[] = [
  {
    stationId: 'carangola-mg',
    stationName: 'Carangola',
    municipality: 'Carangola',
    state: 'MG',
    river: 'Rio Carangola',
    attentionLevelCm: 200,
    alertLevelCm: 300,
    floodLevelCm: 390,
    referenceDatum: 'Régua SGB / Tabela 2 Relatório Anual 2025',
    documentSource: 'Relatório Anual SGB 2025 (Página 5)',
    documentYear: 2025,
    validityStatus: 'valid',
  },
  {
    stationId: 'porciuncula-rj',
    stationName: 'Porciúncula',
    municipality: 'Porciúncula',
    state: 'RJ',
    river: 'Rio Carangola',
    attentionLevelCm: 200,
    alertLevelCm: 370,
    floodLevelCm: 460,
    referenceDatum: 'Régua SGB / Tabela 2 Relatório Anual 2025',
    documentSource: 'Relatório Anual SGB 2025 (Página 5)',
    documentYear: 2025,
    validityStatus: 'valid',
  },
  {
    stationId: 'itaperuna-rj',
    stationName: 'Itaperuna',
    municipality: 'Itaperuna',
    state: 'RJ',
    river: 'Rio Muriaé',
    attentionLevelCm: 290,
    alertLevelCm: 340,
    floodLevelCm: 400,
    referenceDatum: 'Régua SGB / Tabela 2 Relatório Anual 2025',
    documentSource: 'Relatório Anual SGB 2025 (Página 5)',
    documentYear: 2025,
    validityStatus: 'valid',
  },
  {
    stationId: 'cardoso-moreira-rj',
    stationName: 'Cardoso Moreira',
    municipality: 'Cardoso Moreira',
    state: 'RJ',
    river: 'Rio Muriaé',
    attentionLevelCm: 300,
    alertLevelCm: 500,
    floodLevelCm: 750,
    referenceDatum: 'Régua SGB / Tabela 2 Relatório Anual 2025',
    documentSource: 'Relatório Anual SGB 2025 (Página 5)',
    documentYear: 2025,
    validityStatus: 'valid',
  },
  {
    stationId: 'patrocinio-do-muriae-mg',
    stationName: 'Patrocínio do Muriaé',
    municipality: 'Patrocínio do Muriaé',
    state: 'MG',
    river: 'Rio Muriaé',
    attentionLevelCm: 400,
    alertLevelCm: 450,
    floodLevelCm: 500,
    referenceDatum: 'Régua SGB / Tabela 2 Relatório Anual 2025',
    documentSource: 'Relatório Anual SGB 2025 (Página 5)',
    documentYear: 2025,
    validityStatus: 'valid',
  },
];
