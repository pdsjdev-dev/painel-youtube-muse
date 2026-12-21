# Changelog

## v1.1 — 2026-12-21

Correções de segurança, sem mudança de visual nem de funções:

- Conteúdo de terceiros (comentários, autores, títulos, canais,
  descrições e transcrições, inclusive o .txt) é tratado como dado não
  confiável: regra explícita no prompt do agente e delimitação que o
  próprio texto não consegue fechar, em `spawnForRequest`,
  `generateDraft` e `approveReply`.
- Trava de confirmação no servidor: `confirmUpload` e `approveReply`
  só são aceitos vindos do dono na interface (o servidor distingue a
  chamada do usuário da do agente pelos tipos do SDK); agente não
  contorna por `updateUploadStatus`/`updateEngagement`, que só
  registram desfecho de item já confirmado/aprovado.
  `confirmUpload` só aceita item em `aguardando_confirmacao`,
  `updateUpload` não edita item confirmado e `approveReply` não
  reenvia item aprovado/respondido.
- Aba Conexões padronizada com os escopos `youtube.force-ssl`,
  `youtube.readonly` e `yt-analytics.readonly`; orientação de entrega
  de credencial corrigida: client ID/secret só na tela segura de
  conexão do Muse (cliente OAuth do tipo Aplicativo da Web, com o URI
  de redirecionamento da conexão), nunca no chat/painel/repositório.
- `SEGURANCA-E-TRANSPARENCIA.md` sem referência a relatório
  inexistente; aponta para a verificação anti-vazamento do inventário.
- Engajamento guarda o ID do comentário no YouTube
  (`youtubeCommentId`, migração 0005 preservando os dados) e o inclui
  no pedido de resposta aprovada; sem ID, o agente para e pede
  confirmação em vez de adivinhar o comentário.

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
