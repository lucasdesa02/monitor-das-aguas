-- Migration 001: Initial Schema
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS hydro_basins (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL UNIQUE,
    basin_code VARCHAR(50),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rivers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    basin_id UUID REFERENCES hydro_basins(id) ON DELETE CASCADE,
    priority BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(name, basin_id)
);

CREATE TABLE IF NOT EXISTS municipalities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    state VARCHAR(2) NOT NULL,
    priority BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(name, state)
);

CREATE TABLE IF NOT EXISTS data_providers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL UNIQUE,
    url VARCHAR(500),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    river_id UUID REFERENCES rivers(id) ON DELETE SET NULL,
    municipality_id UUID REFERENCES municipalities(id) ON DELETE SET NULL,
    institution VARCHAR(255) NOT NULL,
    station_type VARCHAR(50) DEFAULT 'fluviometric',
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    reference_datum VARCHAR(255),
    cadastral_status VARCHAR(50) DEFAULT 'preliminary',
    operational_status VARCHAR(50) DEFAULT 'unavailable',
    document_source TEXT,
    verification_date DATE DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS station_identifiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    station_id UUID REFERENCES stations(id) ON DELETE CASCADE,
    provider_id UUID REFERENCES data_providers(id) ON DELETE CASCADE,
    external_code VARCHAR(100) NOT NULL,
    is_primary BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(provider_id, external_code)
);

CREATE TABLE IF NOT EXISTS water_level_observations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    station_id UUID REFERENCES stations(id) ON DELETE CASCADE,
    provider_id UUID REFERENCES data_providers(id) ON DELETE SET NULL,
    external_observation_id VARCHAR(100),
    observed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    raw_value DECIMAL(10, 2),
    raw_unit VARCHAR(20) DEFAULT 'cm',
    standardized_value DECIMAL(10, 2),
    reference_datum VARCHAR(255),
    provenance VARCHAR(50) DEFAULT 'experimental',
    quality VARCHAR(50) DEFAULT 'good',
    validation_state VARCHAR(50) DEFAULT 'pending',
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(station_id, observed_at, provider_id)
);

CREATE TABLE IF NOT EXISTS rainfall_observations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    station_id UUID REFERENCES stations(id) ON DELETE CASCADE,
    provider_id UUID REFERENCES data_providers(id) ON DELETE SET NULL,
    observed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    accumulation_hours INTEGER DEFAULT 24,
    value_mm DECIMAL(10, 2) NOT NULL,
    provenance VARCHAR(50) DEFAULT 'experimental',
    quality VARCHAR(50) DEFAULT 'good',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(station_id, observed_at, accumulation_hours)
);

CREATE INDEX IF NOT EXISTS idx_wl_station_time ON water_level_observations(station_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_rf_station_time ON rainfall_observations(station_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_stations_slug ON stations(slug);

ALTER TABLE hydro_basins ENABLE ROW LEVEL SECURITY;
ALTER TABLE rivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE municipalities ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE station_identifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE water_level_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE rainfall_observations ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE ON hydro_basins, rivers, municipalities, data_providers, stations, station_identifiers, water_level_observations, rainfall_observations FROM anon, authenticated;
GRANT SELECT ON hydro_basins, rivers, municipalities, data_providers, stations, station_identifiers, water_level_observations, rainfall_observations TO anon, authenticated;

CREATE POLICY "Public read hydro_basins" ON hydro_basins FOR SELECT USING (true);
CREATE POLICY "Public read rivers" ON rivers FOR SELECT USING (true);
CREATE POLICY "Public read municipalities" ON municipalities FOR SELECT USING (true);
CREATE POLICY "Public read data_providers" ON data_providers FOR SELECT USING (true);
CREATE POLICY "Public read stations" ON stations FOR SELECT USING (true);
CREATE POLICY "Public read station_identifiers" ON station_identifiers FOR SELECT USING (true);
CREATE POLICY "Public read water_level_observations" ON water_level_observations FOR SELECT USING (true);
CREATE POLICY "Public read rainfall_observations" ON rainfall_observations FOR SELECT USING (true);

