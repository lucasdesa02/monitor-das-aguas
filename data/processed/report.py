import pandas as pd
import hashlib
import json
import os

def generate_report(csv_path, station_name, external_code):
    if not os.path.exists(csv_path):
        return {"error": f"File not found: {csv_path}"}
    
    # Calculate sha256 hash
    with open(csv_path, 'rb') as f:
        file_hash = hashlib.sha256(f.read()).hexdigest()
        
    df = pd.read_csv(csv_path)
    
    total = len(df)
    valid = 0
    invalid = 0
    duplicates = 0
    
    seen = set()
    min_val = None
    max_val = None
    min_date = None
    max_date = None
    
    quality_counts = {'good': 0, 'suspect': 0, 'missing': 0, 'invalid': 0}
    
    for _, row in df.iterrows():
        dt = str(row['observed_at'])
        val = row['raw_value']
        qual = str(row['quality'])
        
        if qual in quality_counts:
            quality_counts[qual] += 1
        else:
            quality_counts['good'] += 1
            
        key = f"{external_code}-{dt}"
        if key in seen:
            duplicates += 1
            continue
        seen.add(key)
        
        if pd.notna(val):
            valid += 1
            if min_val is None or val < min_val: min_val = val
            if max_val is None or val > max_val: max_val = val
        else:
            valid += 1 # counted as valid record slot with missing value
            
        if not min_date or dt < min_date: min_date = dt
        if not max_date or dt > max_date: max_date = dt

    return {
        "fileName": os.path.basename(csv_path),
        "fileHash": file_hash,
        "provenanceSource": "INEA",
        "stationName": station_name,
        "externalCode": external_code,
        "historicalPeriod": {
            "start": min_date,
            "end": max_date
        },
        "totalReadings": total,
        "validReadings": total - duplicates,
        "invalidReadings": invalid,
        "duplicateReadings": duplicates,
        "minValue": float(min_val) if min_val is not None else None,
        "maxValue": float(max_val) if max_val is not None else None,
        "unit": "m",
        "referenceDatum": "INEA Padrão Oficial",
        "qualitySummary": quality_counts,
        "isPublishedDefault": False
    }

if __name__ == '__main__':
    rep_2013 = generate_report('data/processed/natividade_2013.csv', 'Natividade', '58934500')
    rep_2020 = generate_report('data/processed/natividade_2020.csv', 'Natividade', '58934500')
    
    print("=== RELATÓRIO DRY-RUN 2013 ===")
    print(json.dumps(rep_2013, indent=2, ensure_ascii=False))
    
    print("\n=== RELATÓRIO DRY-RUN 2020 ===")
    print(json.dumps(rep_2020, indent=2, ensure_ascii=False))
