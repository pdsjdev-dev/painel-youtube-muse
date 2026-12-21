#!/usr/bin/env python3
"""Transcreve um vídeo do YouTube (inclusive de terceiros) para análise de roteiro.

Estratégia, nesta ordem:
1. Legenda automática/manual via yt-dlp (segundos, sem baixar o vídeo).
2. Fallback: baixa só o áudio e transcreve localmente com whisper.cpp
   (whisper-cli + modelo ggml-small-q5_1, baixados na instalação —
   veja scripts/instalar-ferramentas.sh).

Uso: python3 scripts/transcrever.py <url_ou_video_id> [pasta_saida]
Saída: JSON com video_id, titulo, canal, fonte ("legenda-youtube" ou
"whisper-local") e o caminho do .txt com a transcrição limpa.
O áudio temporário é apagado ao final; nada é redistribuído.
Use apenas para análise e criação de conteúdo original seu.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PYLIBS = os.path.join(BASE, "tools", "pylibs")
MODEL = os.path.join(BASE, "tools", "modelos", "ggml-small-q5_1.bin")
ENV = {**os.environ, "PYTHONPATH": PYLIBS}


def whisper_cli():
    for candidate in (
        os.environ.get("WHISPER_CLI"),
        os.path.join(BASE, "tools", "bin", "whisper-cli"),
        shutil.which("whisper-cli"),
    ):
        if candidate and os.path.exists(candidate):
            return candidate
    return None


def ytdlp(*args, timeout=300):
    # yt-dlp sem runtime JS perde formatos/legendas (extração depreciada);
    # usa node quando disponível no ambiente.
    js = ["--js-runtimes", "node"] if shutil.which("node") else []
    return subprocess.run(
        [sys.executable, "-m", "yt_dlp", "--no-warnings", *js, *args],
        capture_output=True, text=True, env=ENV, timeout=timeout,
    )


def meta(url):
    # --ignore-no-formats-error: metadados/legenda não precisam de formato de
    # mídia; sem isso o yt-dlp pode abortar com "Requested format is not
    # available" quando o player não expõe formatos.
    r = ytdlp("--skip-download", "--ignore-no-formats-error", "--print",
              "%(id)s\t%(title)s\t%(channel)s\t%(duration)s", url, timeout=120)
    line = (r.stdout or "").strip().splitlines()
    if not line:
        raise SystemExit(json.dumps({"error": "meta_falhou", "detail": r.stderr[-500:]}))
    vid, title, channel, dur = (line[0].split("\t") + ["", "", "", ""])[:4]
    return vid, title, channel, dur


def clean_srt(text):
    lines, seen = [], set()
    for raw in text.splitlines():
        s = raw.strip()
        if not s or s.isdigit() or "-->" in s:
            continue
        s = re.sub(r"<[^>]+>", "", s).strip()
        if s and s not in seen:
            seen.add(s)
            lines.append(s)
    out, cur = [], ""
    for s in lines:
        cur = f"{cur} {s}".strip()
        if len(cur) > 400:
            out.append(cur)
            cur = ""
    if cur:
        out.append(cur)
    return "\n\n".join(out)


def try_subs(url, tmp):
    r = ytdlp("--skip-download", "--ignore-no-formats-error",
              "--write-auto-subs", "--write-subs",
              "--sub-langs", "pt-orig,pt,pt-BR,en-orig,en",
              "--sub-format", "srt/best",
              "-o", os.path.join(tmp, "sub.%(ext)s"), url, timeout=180)
    srts = sorted(f for f in os.listdir(tmp) if f.endswith(".srt"))
    for pref in ("pt-orig", ".pt.", "pt-BR", "en-orig", ".en."):
        for f in srts:
            if pref in f:
                with open(os.path.join(tmp, f), encoding="utf-8", errors="replace") as fh:
                    return clean_srt(fh.read()), f
    if srts:
        with open(os.path.join(tmp, srts[0]), encoding="utf-8", errors="replace") as fh:
            return clean_srt(fh.read()), srts[0]
    return None, r.stderr[-300:]


def whisper_fallback(url, tmp):
    cli = whisper_cli()
    if not cli or not os.path.exists(MODEL):
        raise SystemExit(json.dumps({
            "error": "whisper_nao_instalado",
            "detail": "Este vídeo não tem legenda e o whisper local não está "
                      "instalado. Rode: bash scripts/instalar-ferramentas.sh",
        }, ensure_ascii=False))
    audio = os.path.join(tmp, "audio.%(ext)s")
    r = ytdlp("-f", "bestaudio", "-x", "--audio-format", "wav",
              "--audio-quality", "0", "-o", audio, url, timeout=600)
    wavs = [f for f in os.listdir(tmp) if f.endswith(".wav")]
    if not wavs:
        raise SystemExit(json.dumps(
            {"error": "audio_falhou", "detail": r.stderr[-500:]}))
    wav = os.path.join(tmp, wavs[0])
    wav16 = os.path.join(tmp, "audio16.wav")
    subprocess.run(["ffmpeg", "-y", "-i", wav, "-ar", "16000", "-ac", "1", wav16],
                   capture_output=True, timeout=300)
    out = os.path.join(tmp, "whisper")
    # small q5 + greedy: cerca de 1,2x a duração do áudio em CPU comum.
    r = subprocess.run([cli, "-m", MODEL, "-l", "auto", "-t", "4",
                        "-bs", "1", "-bo", "1", "-otxt",
                        "-of", out, wav16],
                       capture_output=True, text=True, timeout=3600)
    txt = out + ".txt"
    if not os.path.exists(txt):
        raise SystemExit(json.dumps(
            {"error": "whisper_falhou", "detail": (r.stderr or "")[-500:]}))
    with open(txt, encoding="utf-8", errors="replace") as fh:
        return fh.read().strip()


def main():
    if len(sys.argv) < 2:
        raise SystemExit("uso: python3 scripts/transcrever.py <url_ou_video_id> [pasta_saida]")
    url = sys.argv[1]
    if re.fullmatch(r"[\w-]{11}", url):
        url = f"https://www.youtube.com/watch?v={url}"
    if not url.startswith(("https://www.youtube.com/", "https://youtu.be/")):
        raise SystemExit(json.dumps({"error": "url_invalida",
                                     "detail": "Informe uma URL do YouTube ou o ID do vídeo."}))
    outdir = sys.argv[2] if len(sys.argv) > 2 else os.path.join(BASE, "transcricoes")
    os.makedirs(outdir, exist_ok=True)
    vid, title, channel, dur = meta(url)
    with tempfile.TemporaryDirectory() as tmp:
        text, info = try_subs(url, tmp)
        source = "legenda-youtube"
        if not text or len(text) < 200:
            text = whisper_fallback(url, tmp)
            source = "whisper-local"
    path = os.path.join(outdir, f"{vid}.txt")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(f"{title}\nCanal: {channel}\nVídeo: {url}\nFonte: {source}\n\n{text}\n")
    print(json.dumps({
        "video_id": vid, "title": title, "channel": channel,
        "duration_s": dur, "source": source, "chars": len(text),
        "path": path, "preview": text[:400],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
