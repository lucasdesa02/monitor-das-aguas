-- Migration 002: Seed Initial Data (Idempotent)
-- Bacia do Rio Muriaé e Estações Preliminares (Fase 1 & 2)

-- 1. Basin
INSERT INTO hydro_basins (name, basin_code, description)
VALUES ('Bacia do Rio Muriaé', 'MUR-01', 'Bacia hidrográfica do Rio Muriaé, abrangendo Minas Gerais e Rio de Janeiro.')
ON CONFLICT (name) DO NOTHING;

-- 2. Rivers
INSERT INTO rivers (name, basin_id, priority)
SELECT 'Rio Carangola', id, TRUE FROM hydro_basins WHERE name = 'Bacia do Rio Muriaé'
ON CONFLICT DO NOTHING;

INSERT INTO rivers (name, basin_id, priority)
SELECT 'Rio Muriaé', id, TRUE FROM hydro_basins WHERE name = 'Bacia do Rio Muriaé'
ON CONFLICT DO NOTHING;

-- 3. Municipalities
INSERT INTO municipalities (name, state, priority) VALUES
('Carangola', 'MG', TRUE),
('Porciúncula', 'RJ', TRUE),
('Natividade', 'RJ', TRUE),
('Patrocínio do Muriaé', 'MG', TRUE),
('Itaperuna', 'RJ', TRUE),
('Cardoso Moreira', 'RJ', TRUE)
ON CONFLICT (name, state) DO NOTHING;

-- 4. Data Providers
INSERT INTO data_providers (name, url, description) VALUES
('SGB / SACE', 'https://sace.sgb.gov.br/', 'Serviço Geológico do Brasil — Sistema de Alerta de Eventos Críticos'),
('ANA', 'https://www.ana.gov.br/', 'Agência Nacional de Águas e Saneamento Básico'),
('INEA', 'https://alertadecheias.inea.rj.gov.br/', 'Instituto Estadual do Ambiente — RJ')
ON CONFLICT (name) DO NOTHING;

-- 5. Stations (Preliminary)
INSERT INTO stations (slug, name, river_id, municipality_id, institution, station_type, cadastral_status, operational_status, document_source, verification_date)
SELECT 
    'carangola-mg', 'Carangola', r.id, m.id, 'SGB / ANA (Pendente de Validação)', 'fluviometric', 'preliminary', 'unavailable', 'Cadastro preliminar Fase 1', CURRENT_DATE
FROM rivers r, municipalities m 
WHERE r.name = 'Rio Carangola' AND m.name = 'Carangola' AND m.state = 'MG'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO stations (slug, name, river_id, municipality_id, institution, station_type, cadastral_status, operational_status, document_source, verification_date)
SELECT 
    'porciuncula-rj', 'Porciúncula', r.id, m.id, 'INEA / SGB (Pendente de Validação)', 'fluviometric', 'preliminary', 'unavailable', 'Cadastro preliminar Fase 1', CURRENT_DATE
FROM rivers r, municipalities m 
WHERE r.name = 'Rio Carangola' AND m.name = 'Porciúncula' AND m.state = 'RJ'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO stations (slug, name, river_id, municipality_id, institution, station_type, cadastral_status, operational_status, document_source, verification_date)
SELECT 
    'natividade-rj', 'Natividade', r.id, m.id, 'INEA / SGB (Pendente de Validação)', 'fluviometric', 'preliminary', 'unavailable', 'Cadastro preliminar Fase 1', CURRENT_DATE
FROM rivers r, municipalities m 
WHERE r.name = 'Rio Carangola' AND m.name = 'Natividade' AND m.state = 'RJ'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO stations (slug, name, river_id, municipality_id, institution, station_type, cadastral_status, operational_status, document_source, verification_date)
SELECT 
    'patrocinio-do-muriae-mg', 'Patrocínio do Muriaé', r.id, m.id, 'SGB / ANA (Pendente de Validação)', 'fluviometric', 'preliminary', 'unavailable', 'Cadastro preliminar Fase 1', CURRENT_DATE
FROM rivers r, municipalities m 
WHERE r.name = 'Rio Muriaé' AND m.name = 'Patrocínio do Muriaé' AND m.state = 'MG'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO stations (slug, name, river_id, municipality_id, institution, station_type, cadastral_status, operational_status, document_source, verification_date)
SELECT 
    'itaperuna-rj', 'Itaperuna', r.id, m.id, 'INEA / SGB (Pendente de Validação)', 'fluviometric', 'preliminary', 'unavailable', 'Cadastro preliminar Fase 1', CURRENT_DATE
FROM rivers r, municipalities m 
WHERE r.name = 'Rio Muriaé' AND m.name = 'Itaperuna' AND m.state = 'RJ'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO stations (slug, name, river_id, municipality_id, institution, station_type, cadastral_status, operational_status, document_source, verification_date)
SELECT 
    'cardoso-moreira-rj', 'Cardoso Moreira', r.id, m.id, 'INEA / SGB (Pendente de Validação)', 'fluviometric', 'preliminary', 'unavailable', 'Cadastro preliminar Fase 1', CURRENT_DATE
FROM rivers r, municipalities m 
WHERE r.name = 'Rio Muriaé' AND m.name = 'Cardoso Moreira' AND m.state = 'RJ'
ON CONFLICT (slug) DO NOTHING;

-- 6. Station External Identifiers (Preliminary Codes)
INSERT INTO station_identifiers (station_id, provider_id, external_code, is_primary)
SELECT s.id, p.id, '58930000', TRUE FROM stations s, data_providers p WHERE s.slug = 'carangola-mg' AND p.name = 'SGB / SACE'
ON CONFLICT (provider_id, external_code) DO NOTHING;

INSERT INTO station_identifiers (station_id, provider_id, external_code, is_primary)
SELECT s.id, p.id, '58934000', TRUE FROM stations s, data_providers p WHERE s.slug = 'porciuncula-rj' AND p.name = 'INEA'
ON CONFLICT (provider_id, external_code) DO NOTHING;

INSERT INTO station_identifiers (station_id, provider_id, external_code, is_primary)
SELECT s.id, p.id, '58934500', TRUE FROM stations s, data_providers p WHERE s.slug = 'natividade-rj' AND p.name = 'INEA'
ON CONFLICT (provider_id, external_code) DO NOTHING;

INSERT INTO station_identifiers (station_id, provider_id, external_code, is_primary)
SELECT s.id, p.id, '58920000', TRUE FROM stations s, data_providers p WHERE s.slug = 'patrocinio-do-muriae-mg' AND p.name = 'SGB / SACE'
ON CONFLICT (provider_id, external_code) DO NOTHING;

INSERT INTO station_identifiers (station_id, provider_id, external_code, is_primary)
SELECT s.id, p.id, '58940000', TRUE FROM stations s, data_providers p WHERE s.slug = 'itaperuna-rj' AND p.name = 'INEA'
ON CONFLICT (provider_id, external_code) DO NOTHING;

INSERT INTO station_identifiers (station_id, provider_id, external_code, is_primary)
SELECT s.id, p.id, '58960000', TRUE FROM stations s, data_providers p WHERE s.slug = 'cardoso-moreira-rj' AND p.name = 'INEA'
ON CONFLICT (provider_id, external_code) DO NOTHING;
