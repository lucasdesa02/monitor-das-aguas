#!/usr/bin/env bash
# Avisa quando a captura ao vivo da câmera de Orizânia para de funcionar.
#
# Depois de 3 leituras seguidas sem vídeo ao vivo (≈30 min), abre uma Issue no
# repositório mencionando o dono — o GitHub manda e-mail e notificação no app.
# Quando a captura ao vivo volta, comenta e fecha a Issue sozinho.
# Nunca abre duas Issues para o mesmo problema.
#
# Precisa de: permissions: issues: write  e  GITHUB_TOKEN no env.
set -uo pipefail

DONO="lucasdesa02"
PREFIXO="📷 Câmera de Orizânia"
LIMITE_FALHAS=3
CONTADOR=/tmp/orizania-falhas-seguidas
API="https://api.github.com/repos/${GITHUB_REPOSITORY}"
AUTH=(-H "Authorization: Bearer ${GITHUB_TOKEN}" -H "Accept: application/vnd.github+json")

ESTADO=$(cat /tmp/orizania-captura.txt 2>/dev/null || echo "desconhecido")
echo "Captura: $ESTADO"

# Issue de captura já aberta (se houver)
ISSUE=$(curl -fsS "${AUTH[@]}" "$API/issues?state=open&per_page=50" \
  | jq -r --arg p "$PREFIXO" '[.[] | select(.pull_request | not) | select(.title | startswith($p))][0].number // empty') \
  || ISSUE=""

case "$ESTADO" in
  ao_vivo*)
    echo 0 > "$CONTADOR"
    if [ -n "$ISSUE" ]; then
      curl -fsS "${AUTH[@]}" -X POST "$API/issues/$ISSUE/comments" \
        -d "$(jq -n --arg b "✅ Captura ao vivo voltou a funcionar em $(date -u +'%d/%m %H:%M') UTC. Fechando automaticamente." '{body:$b}')" >/dev/null
      curl -fsS "${AUTH[@]}" -X PATCH "$API/issues/$ISSUE" -d '{"state":"closed","state_reason":"completed"}' >/dev/null
      echo "Issue #$ISSUE fechada (captura ao vivo normalizada)"
    fi
    exit 0
    ;;
  cookies_expirados|sem_cookies|sem_formato) ;;
  *) exit 0 ;;   # câmera offline, erro de rede etc. — não é problema de captura
esac

FALHAS=$(( $(cat "$CONTADOR" 2>/dev/null || echo 0) + 1 ))
echo "$FALHAS" > "$CONTADOR"
echo "Falhas seguidas da captura ao vivo: $FALHAS"
[ "$FALHAS" -lt "$LIMITE_FALHAS" ] && exit 0
[ -n "$ISSUE" ] && { echo "Issue #$ISSUE já aberta"; exit 0; }

case "$ESTADO" in
  cookies_expirados)
    TITULO="$PREFIXO: cookies do YouTube expiraram"
    CORPO="@${DONO} o YouTube recusou os cookies (\"confirme que você não é um bot\"). O robô segue medindo pela thumbnail, com alguns minutos de atraso e confiança menor.

**Como resolver (5 min):**
1. Chrome → janela anônima → login no YouTube com a **conta secundária**.
2. Nessa aba, abra https://www.youtube.com/robots.txt (única aba anônima aberta).
3. Extensão **Get cookies.txt LOCALLY** → exportar cookies de youtube.com.
4. Feche a janela anônima e não abra essa sessão de novo.
5. Settings → Secrets and variables → Actions → Segredos → \`YOUTUBE_COOKIES\` → **Update** → cole o conteúdo.
6. Actions → *Orizânia — Nível por Câmera* → cancele a execução atual → **Run workflow**.

Esta Issue fecha sozinha quando a captura ao vivo voltar." ;;
  sem_cookies)
    TITULO="$PREFIXO: secret YOUTUBE_COOKIES vazio"
    CORPO="@${DONO} o secret \`YOUTUBE_COOKIES\` não está configurado, então o YouTube bloqueia a captura ao vivo. O robô segue pela thumbnail. Configure o secret e reinicie o workflow. Esta Issue fecha sozinha quando a captura ao vivo voltar." ;;
  sem_formato)
    TITULO="$PREFIXO: YouTube não entregou o vídeo ao vivo"
    CORPO="@${DONO} os cookies foram aceitos, mas nenhum cliente do YouTube (mweb, web_embedded, padrão, web_safari, tv) entregou o vídeo nas últimas ${LIMITE_FALHAS} leituras. Normalmente é mudança do lado do YouTube e se resolve com atualização do yt-dlp (o workflow já usa a versão nightly a cada execução). Se durar mais de 2 dias, veja o log em Actions. O robô segue pela thumbnail. Esta Issue fecha sozinha quando a captura ao vivo voltar." ;;
esac

if curl -fsS "${AUTH[@]}" -X POST "$API/issues" \
    -d "$(jq -n --arg t "$TITULO" --arg b "$CORPO" '{title:$t, body:$b}')" >/dev/null; then
  echo "Issue aberta: $TITULO"
else
  echo "Não consegui abrir a Issue (verifique 'issues: write' no workflow)"
fi
exit 0
