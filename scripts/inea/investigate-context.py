"""Auditoria local somente leitura. Não importa módulos de persistência."""
import csv
import hashlib
import json
from pathlib import Path
from datetime import timezone
from zoneinfo import ZoneInfo
import openpyxl


def investigate():
    root = Path(__file__).resolve().parents[2]
    source = root / 'data/imports/Natividade.xlsx'
    audit = root / 'data/processed/audit_48h_2020.csv'
    rows = list(csv.DictReader(audit.open(encoding='utf-8')))
    by_time = {r['observed_at']: r for r in rows}
    sheet = openpyxl.load_workbook(source, read_only=True, data_only=True)['2020']
    # Somente cabeçalho e contexto até 03/01 01:00, sem processar o ano.
    original = list(sheet.iter_rows(min_row=3, max_row=199, values_only=True))
    target = next(i for i, r in enumerate(original) if r[0].isoformat() == '2020-01-02T22:00:00')
    context = []
    for i in range(target - 12, target + 13):
        r = original[i]
        dt = r[0].replace(tzinfo=timezone.utc)
        audited = by_time.get(dt.isoformat())
        prev = original[i - 1]
        delta = round((r[2] - prev[2]) * 100, 2) if isinstance(r[2], (int, float)) and isinstance(prev[2], (int, float)) else None
        context.append({'xlsx_row': i + 3, 'utc': dt.isoformat(), 'brasilia': dt.astimezone(ZoneInfo('America/Sao_Paulo')).isoformat(), 'raw_m': r[2], 'source_quality': r[8], 'corrected_m': r[4], 'audit_quality': audited['quality'] if audited else 'fora da amostra', 'delta_adjacent_cm': delta})
    mismatches = []
    for i, r in enumerate(original[:192]):
        a = by_time[r[0].replace(tzinfo=timezone.utc).isoformat()]
        if a['quality'] == 'good' and r[8] == 'Suspeito':
            mismatches.append({'xlsx_row': i + 3, 'utc': a['observed_at'], 'raw_m': r[2]})
    print(json.dumps({'xlsx_sha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'audit_sha256': hashlib.sha256(audit.read_bytes()).hexdigest(), 'context': context, 'good_conflicting_with_source': mismatches}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    investigate()
