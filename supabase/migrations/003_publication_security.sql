-- Migration 003: Publication Security and Privacy Control (Corrected & Refined)
-- Monitor das Águas — Prompt 04.1

-- 1. Add explicit publication control column to tables
ALTER TABLE stations 
ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT FALSE NOT NULL;

ALTER TABLE water_level_observations 
ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT FALSE NOT NULL;

ALTER TABLE rainfall_observations 
ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT FALSE NOT NULL;

-- 2. Publish ONLY the 6 initial seeded stations explicitly by their slugs (new stations remain private by default)
UPDATE stations 
SET is_published = TRUE 
WHERE slug IN (
    'carangola-mg',
    'porciuncula-rj',
    'natividade-rj',
    'patrocinio-do-muriae-mg',
    'itaperuna-rj',
    'cardoso-moreira-rj'
);

-- 3. Create private schema and table for sensitive metadata (precise coordinates, equipment metadata, secure credential references, private notes)
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.station_private_metadata (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    station_id UUID REFERENCES public.stations(id) ON DELETE CASCADE,
    precise_latitude DECIMAL(11, 8),
    precise_longitude DECIMAL(12, 8),
    equipment_metadata JSONB,
    credential_hash VARCHAR(255),     -- Hashed token or secret reference (never plaintext credentials)
    vault_secret_ref VARCHAR(255),    -- Supabase Vault secret reference for secure IoT connection
    connection_details TEXT,
    private_operational_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(station_id)
);

-- Enable RLS and revoke all access from PUBLIC, anon, and authenticated on private schema and tables
ALTER TABLE private.station_private_metadata ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA private FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA private REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;

-- 4. Revise RLS Policies for public tables (Drop old permissive policies to avoid OR combination bypass)
DROP POLICY IF EXISTS "Public read stations" ON stations;
DROP POLICY IF EXISTS "Public read station_identifiers" ON station_identifiers;
DROP POLICY IF EXISTS "Public read water_level_observations" ON water_level_observations;
DROP POLICY IF EXISTS "Public read rainfall_observations" ON rainfall_observations;

-- Create strict policies ensuring only published records are readable by public (anon/authenticated)
CREATE POLICY "Public read published stations" ON stations 
    FOR SELECT 
    USING (is_published = TRUE);

CREATE POLICY "Public read published station identifiers" ON station_identifiers 
    FOR SELECT 
    USING (
        EXISTS (
            SELECT 1 FROM stations s 
            WHERE s.id = station_identifiers.station_id 
              AND s.is_published = TRUE
        )
    );

CREATE POLICY "Public read published water level observations" ON water_level_observations 
    FOR SELECT 
    USING (
        is_published = TRUE AND 
        EXISTS (
            SELECT 1 FROM stations s 
            WHERE s.id = water_level_observations.station_id 
              AND s.is_published = TRUE
        )
    );

CREATE POLICY "Public read published rainfall observations" ON rainfall_observations 
    FOR SELECT 
    USING (
        is_published = TRUE AND 
        EXISTS (
            SELECT 1 FROM stations s 
            WHERE s.id = rainfall_observations.station_id 
              AND s.is_published = TRUE
        )
    );

-- 5. Explicitly reinforce block on anonymous and non-admin writes across all public tables
REVOKE INSERT, UPDATE, DELETE ON hydro_basins, rivers, municipalities, data_providers, stations, station_identifiers, water_level_observations, rainfall_observations FROM anon, authenticated;
