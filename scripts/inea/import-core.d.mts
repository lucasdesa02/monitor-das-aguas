export const HASH: string;
export const PROJECT: string;
export const STATION: string;
export const PROVIDER: string;
export const START: string;
export const END: string;
export interface AuditRow {
  station_id: string;
  provider_id: string;
  observed_at: string;
  raw_value: number | null;
  raw_unit: string;
  standardized_value: number | null;
  reference_datum: null;
  provenance: string;
  quality: 'good' | 'suspect' | 'missing';
  validation_state: string;
  is_published: boolean;
  metadata: { audit_sha256: string; source_row_index: number; justification: string };
}
export function prepareAudit(buffer: Buffer): { rows: AuditRow[]; counts: { good: number; suspect: number; missing: number }; hash: string };
export function planInsert<T extends { observed_at: string }>(rows: AuditRow[], existing: T[]): { pending: AuditRow[]; conflicts: T[] };
export function assertWrite(args: string[], file: string, env: Record<string, string | undefined>): boolean;
export function insertOnly(client: { from(table: string): { upsert(rows: AuditRow[], options: { onConflict: string; ignoreDuplicates: boolean }): { select(columns: string): PromiseLike<{ data: { id: string; observed_at: string }[] | null; error: unknown }> } } }, rows: AuditRow[]): Promise<{ id: string; observed_at: string }[]>;
