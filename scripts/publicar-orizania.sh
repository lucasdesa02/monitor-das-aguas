#!/usr/bin/env bash
# Publica o resultado de uma leitura no branch camera-data.
# Usa um worktree separado (/tmp/camera-data) para não trocar o branch da pasta
# principal, onde estão os scripts que o loop continua executando.
set -euo pipefail

RESULT=/tmp/orizania-result.json
WT=/tmp/camera-data
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# Resultado inválido/ausente vira "sem leitura" em vez de quebrar a publicação
if ! jq -e . "$RESULT" >/dev/null 2>&1; then
  echo '{"level_m": null, "error": "resultado_invalido", "confidence": "none"}' > "$RESULT"
fi

if [ ! -d "$WT" ]; then
  git fetch origin camera-data
  git worktree add "$WT" origin/camera-data --detach
fi

cd "$WT"
git fetch -q origin camera-data
git reset -q --hard origin/camera-data

# Último estado: todos os campos do script + horários
jq --arg ts "$TIMESTAMP" \
  '. + {timestamp: (if .level_m != null then $ts else null end), last_checked: $ts}' \
  "$RESULT" > orizania-latest.json

# Histórico: só leituras publicadas (level_m != null), últimas 288 (≈48 h a cada 10 min)
LEVEL=$(jq -r 'if .level_m != null then .level_m else empty end' "$RESULT")
if [ -n "$LEVEL" ]; then
  [ -f orizania-history.json ] || echo '[]' > orizania-history.json
  ENTRY=$(jq --arg ts "$TIMESTAMP" \
    '{level_m, below_zero, confidence, timestamp: $ts, algoritmo_m, ia_m}' "$RESULT")
  jq --argjson e "$ENTRY" '. + [$e] | .[-288:]' orizania-history.json > /tmp/hist.json
  mv /tmp/hist.json orizania-history.json
fi

[ -f /tmp/orizania-frame.jpg ] && cp /tmp/orizania-frame.jpg frame-latest.jpg
[ -f /tmp/orizania-recorte-ia.jpg ] && cp /tmp/orizania-recorte-ia.jpg recorte-ia-latest.jpg

git add -A
if git diff --staged --quiet; then
  echo "Sem alteração nos dados"
  exit 0
fi

if [ -n "$LEVEL" ]; then
  MSG="dados: Orizânia ${LEVEL}m @ ${TIMESTAMP} [skip ci]"
else
  MSG="check: Orizânia sem leitura ($(jq -r '.error // "?"' "$RESULT")) @ ${TIMESTAMP} [skip ci]"
fi
git -c user.name="Orizânia Camera Bot" -c user.email="camera-bot@users.noreply.github.com" commit -q -m "$MSG"
git push -q origin HEAD:camera-data
echo "Publicado: $MSG"
