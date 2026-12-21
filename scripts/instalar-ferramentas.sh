#!/usr/bin/env bash
# Instala as ferramentas locais do Painel do Criador — YouTube Trends.
# Tudo fica dentro desta pasta (tools/), nada é instalado no sistema
# e nenhum peso de modelo vem embutido no repositório.
#
# O que baixa, com tamanhos aproximados:
#   1. yt-dlp 2026.12.12 via pip, em tools/pylibs (~3 MB) — licença Unlicense
#   2. Modelo Whisper ggml-small-q5_1 (~190 MB) do Hugging Face
#      (ggerganov/whisper.cpp), com verificação SHA-256 — pesos MIT (OpenAI Whisper)
# O binário whisper-cli (whisper.cpp, MIT) NÃO é baixado por este script:
# compile a partir do código-fonte ou aponte WHISPER_CLI para um existente.
# Sem ele, a transcrição por legenda (caso comum) funciona normalmente;
# só o fallback de áudio fica indisponível.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v python3 >/dev/null || { echo "python3 não encontrado (3.10+ necessário)"; exit 1; }
python3 - <<'PY'
import sys
if sys.version_info < (3, 10):
    raise SystemExit(f"Python {sys.version.split()[0]} é antigo demais; use 3.10+")
PY

echo "==> yt-dlp em tools/pylibs"
python3 -m pip install --quiet --target tools/pylibs "yt-dlp==2026.12.12"
PYTHONPATH=tools/pylibs python3 -m yt_dlp --version

MODELO="tools/modelos/ggml-small-q5_1.bin"
SHA_ESPERADO="ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb"
mkdir -p tools/modelos
if [ -f "$MODELO" ] && echo "$SHA_ESPERADO  $MODELO" | sha256sum -c - >/dev/null 2>&1; then
  echo "==> modelo Whisper já presente e íntegro"
else
  echo "==> baixando modelo Whisper (~190 MB)"
  curl -fL --progress-bar -o "$MODELO.parcial" \
    "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin"
  echo "$SHA_ESPERADO  $MODELO.parcial" | sha256sum -c -
  mv "$MODELO.parcial" "$MODELO"
fi

if [ -x tools/bin/whisper-cli ] || command -v whisper-cli >/dev/null; then
  echo "==> whisper-cli encontrado"
else
  cat <<'EOF'
==> whisper-cli não encontrado (opcional, só para vídeos sem legenda).
    Para compilar (whisper.cpp, MIT):
      git clone https://github.com/ggml-org/whisper.cpp
      cmake -S whisper.cpp -B whisper.cpp/build && cmake --build whisper.cpp/build -j
      mkdir -p tools/bin && cp whisper.cpp/build/bin/whisper-cli tools/bin/
    Ou defina WHISPER_CLI=/caminho/para/whisper-cli.
EOF
fi
echo "Pronto. Teste: python3 scripts/transcrever.py <url-de-um-video>"
