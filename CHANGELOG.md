# Changelog

## v1 — 2026-12-21

Primeira publicação gratuita da estrutura seca do Painel do Criador —
YouTube Trends:

- Código-fonte completo do painel (Ideias/Tendências, Quadro, Lives,
  Painel do canal, Upload, SEO com biblioteca, Engajamento, Conexões,
  sidebar de pedidos), sem dados de nenhum canal.
- Transcrição de vídeos de referência (legenda via yt-dlp, fallback
  áudio + Whisper local) e roteiro recriado completo para teleprompter.
- Botão “Gerar roteiro” em ideias novas; publicadas no accordion de
  histórico; não respondidos no topo do Engajamento.
- Conector `custom.youtube` pelas APIs oficiais do Google, com
  `access_type=offline` para a conexão não expirar de hora em hora.
- README de instalação, segurança/transparência e licenças.
