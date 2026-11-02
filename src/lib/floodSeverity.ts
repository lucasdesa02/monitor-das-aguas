export type FloodSeverity = 'Alta' | 'Média' | 'Baixa';

export function getSeverityColor(severity: FloodSeverity): string {
  switch (severity) {
    case 'Alta':
      return '#dc2626';
    case 'Média':
      return '#f59e0b';
    case 'Baixa':
      return '#3b82f6';
    default:
      return '#64748b';
  }
}

export function getSeverityLabel(severity: FloodSeverity): string {
  switch (severity) {
    case 'Alta':
      return 'Alta (Cota ≥ 100m)';
    case 'Média':
      return 'Média (Cota 50-100m)';
    case 'Baixa':
      return 'Baixa (Cota < 50m)';
    default:
      return 'Desconhecida';
  }
}