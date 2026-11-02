import pandas as pd
import numpy as np
import pytz
import os
import sys

def convert_inea_sheet_to_csv(xlsx_path, sheet_name, output_csv_path, is_telemetered=False, year=2020):
    try:
        # Determine header and columns based on INEA standards
        # < 2015: header on row 0, local time (America/Sao_Paulo)
        # >= 2015: header on row 1, GMT/UTC time
        header_idx = 1 if is_telemetered else 0
        
        df = pd.read_excel(xlsx_path, sheet_name=str(sheet_name), header=header_idx)
        
        # Clean column names
        df.columns = [str(c).strip() for c in df.columns]
        
        # Identify datetime and level columns
        date_col = None
        level_col = None
        
        for c in df.columns:
            if 'data' in c.lower() and ('hora' in c.lower() or 'gmt' in c.lower()):
                date_col = c
                break
        if not date_col:
            for c in df.columns:
                if 'data' in c.lower():
                    date_col = c
                    break
                    
        for c in df.columns:
            if 'nível' in c.lower() or 'nivel' in c.lower():
                # Avoid correction columns if primary exists
                if 'correção' not in c.lower() and 'correcao' not in c.lower():
                    level_col = c
                    break
        if not level_col and len(df.columns) > 2:
            # fallback
            for c in df.columns:
                if 'nível' in c.lower() or 'nivel' in c.lower():
                    level_col = c
                    break

        if not date_col or not level_col:
            print(f"Warning: Sheet {sheet_name} missing date_col ({date_col}) or level_col ({level_col}). Columns: {df.columns.tolist()}")
            return False

        print(f"Processing Sheet {sheet_name} | DateCol: '{date_col}' | LevelCol: '{level_col}' | Telemetered: {is_telemetered}")

        records = []
        sp_tz = pytz.timezone('America/Sao_Paulo')
        utc_tz = pytz.utc

        for _, row in df.iterrows():
            raw_date_val = row[date_col]
            raw_level_val = row[level_col]

            if pd.isna(raw_date_val):
                continue

            # Parse date
            try:
                dt = pd.to_datetime(raw_date_val)
                if pd.isna(dt):
                    continue
            except:
                continue

            # Apply timezone rules per INEA guidelines:
            # - < 2015: Local time (America/Sao_Paulo), localize with ambiguity/DST handling, convert to UTC
            # - >= 2015: International/GMT time, treat as UTC
            try:
                if is_telemetered:
                    # Already UTC/GMT
                    if dt.tzinfo is None:
                        dt_utc = utc_tz.localize(dt)
                    else:
                        dt_utc = dt.astimezone(utc_tz)
                else:
                    # Local time America/Sao_Paulo
                    if dt.tzinfo is None:
                        dt_local = sp_tz.localize(dt, is_dst=None)
                    else:
                        dt_local = dt.astimezone(sp_tz)
                    dt_utc = dt_local.astimezone(utc_tz)
            except Exception as ex:
                # Fallback if ambiguous daylight saving time error occurs
                try:
                    if not is_telemetered:
                        dt_local = sp_tz.localize(dt, is_dst=False)
                        dt_utc = dt_local.astimezone(utc_tz)
                    else:
                        dt_utc = dt
                except:
                    continue

            # Parse level value
            parsed_level = None
            quality = 'good'
            
            if pd.isna(raw_level_val) or raw_level_val == '-' or str(raw_level_val).strip() == '':
                parsed_level = None
                quality = 'missing'
            else:
                try:
                    # handle comma decimal separator if string
                    val_str = str(raw_level_val).replace(',', '.')
                    parsed_level = float(val_str)
                    if parsed_level < -10 or parsed_level > 30: # Physical bounds check for river level in meters
                        quality = 'suspect'
                except:
                    parsed_level = None
                    quality = 'invalid'

            records.append({
                'observed_at': dt_utc.isoformat(),
                'raw_value': parsed_level,
                'raw_unit': 'm',
                'standardized_value': round(parsed_level * 100, 2) if parsed_level is not None else None,
                'reference_datum': None,
                'provenance': 'official',
                'quality': quality,
                'validation_state': 'pending'
            })

        df_out = pd.DataFrame(records)
        os.makedirs(os.path.dirname(output_csv_path), exist_ok=True)
        df_out.to_csv(output_csv_path, index=False)
        print(f"Saved {len(df_out)} records to {output_csv_path}")
        return True

    except Exception as e:
        print(f"Error processing sheet {sheet_name}: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == '__main__':
    # Test execution for Natividade.xlsx
    xlsx = 'data/imports/Natividade.xlsx'
    out_dir = 'data/processed'
    os.makedirs(out_dir, exist_ok=True)
    
    # Example sheets: 2013 (conventional, <2015), 2020 (telemetered, >=2015)
    convert_inea_sheet_to_csv(xlsx, '2013', os.path.join(out_dir, 'natividade_2013.csv'), is_telemetered=False, year=2013)
    convert_inea_sheet_to_csv(xlsx, '2020', os.path.join(out_dir, 'natividade_2020.csv'), is_telemetered=True, year=2020)
