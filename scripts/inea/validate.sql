-- Somente leitura. Executar administrativamente APÓS a importação autorizada.
-- Não cria tabelas, funções, migrações ou políticas.
SELECT s.id AS station_id, s.slug, p.id AS provider_id, p.name, si.external_code
FROM stations s JOIN station_identifiers si ON si.station_id = s.id
JOIN data_providers p ON p.id = si.provider_id
WHERE s.slug = 'natividade-rj' AND p.name = 'INEA';

SELECT count(*) AS total, min(observed_at) AS first_utc, max(observed_at) AS last_utc,
 count(*) FILTER (WHERE quality = 'good') AS good,
 count(*) FILTER (WHERE quality = 'suspect') AS suspect,
 count(*) FILTER (WHERE quality = 'missing') AS missing,
 count(*) FILTER (WHERE raw_value IS NULL AND standardized_value IS NULL) AS nulls,
 count(*) FILTER (WHERE reference_datum IS NOT NULL OR provenance <> 'official'
   OR validation_state <> 'pending' OR is_published IS DISTINCT FROM FALSE) AS unsafe,
 count(*) FILTER (WHERE standardized_value IS DISTINCT FROM
   CASE raw_unit WHEN 'm' THEN raw_value * 100 WHEN 'cm' THEN raw_value END) AS wrong_conversion
FROM water_level_observations
WHERE station_id = 'a9664126-ce47-42a7-a200-a256e9ab5f65'
 AND provider_id = 'de28da38-e442-40fb-b6aa-11127518dc28'
 AND observed_at >= '2020-01-01T00:00:00Z' AND observed_at < '2020-01-03T00:00:00Z';

SELECT raw_unit, quality, validation_state, is_published, provenance, reference_datum,
 count(*), min(raw_value), max(raw_value), min(standardized_value), max(standardized_value)
FROM water_level_observations
WHERE station_id = 'a9664126-ce47-42a7-a200-a256e9ab5f65'
 AND provider_id = 'de28da38-e442-40fb-b6aa-11127518dc28'
 AND observed_at >= '2020-01-01T00:00:00Z' AND observed_at < '2020-01-03T00:00:00Z'
GROUP BY raw_unit, quality, validation_state, is_published, provenance, reference_datum;

SELECT station_id, provider_id, observed_at, count(*)
FROM water_level_observations
WHERE station_id = 'a9664126-ce47-42a7-a200-a256e9ab5f65'
 AND provider_id = 'de28da38-e442-40fb-b6aa-11127518dc28'
 AND observed_at >= '2020-01-01T00:00:00Z' AND observed_at < '2020-01-03T00:00:00Z'
GROUP BY station_id, provider_id, observed_at HAVING count(*) > 1;

-- Inspecionar restrição e RLS reais antes da autorização; SELECT somente.
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid = 'public.water_level_observations'::regclass;
SELECT relrowsecurity FROM pg_class WHERE oid = 'public.water_level_observations'::regclass;
SELECT policyname, roles, cmd, qual, with_check FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'water_level_observations';
