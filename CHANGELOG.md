# Changelog

## v2.0 — 2026-12-27

Repaginação visual completa + cartão único no Quadro, sem mudança de
arquitetura nem de dados (nenhuma migração nova):

- **Visual novo, mais leve**: navegação em **sidebar esquerda** com as
  áreas do painel e contadores discretos; containers e cards brancos
  compactos com sombra leve sobre fundo claro com grade de pontos;
  títulos grafite compactos; ação principal preta em pílula; vermelho
  só como acento mínimo. Saíram o fundo quadriculado pesado, os cards
  glass com blur, os títulos gigantes vermelhos e os elementos
  decorativos grandes — a tela ficou menos carregada e repinta menos.
  Pedidos ao agente continuam recolhíveis (painel direito no desktop,
  gaveta no celular).
- **Um vídeo de referência = um cartão só no Quadro**: salvar a ideia a
  partir de uma tendência e depois transcrever/recriar o roteiro do
  mesmo vídeo (em qualquer ordem) une análise + roteiro completo ao
  cartão existente, preservando título, notas, instruções de thumb,
  poses e thumbnails, em status único **aprovada** (pronta para gravar,
  com Thumbnails e modal). O status “roteiro” não nasce mais da
  transcrição e refazer a transcrição atualiza o mesmo cartão, sem
  duplicar (idempotente).

## v1.2 — 2026-12-27

Sincronização com o painel vivo (fonte real atualizada, estrutura seca):

- **Thumbnails em ideias aprovadas**: biblioteca de até 6 fotos de pose
  (seleção por ideia), thumb de referência para remodelagem de
  composição/estilo, 3 variantes A/B 1280×720 geradas pelo agente do
  Muse, download/favorita, feedback e refazer mantendo versões, campo
  “Instruções para o agente” salvo por ideia (migrações 0006 e 0008).
  Sem pose selecionada não gera rosto inventado; nada publica — o
  arquivo é baixado e subido manualmente pelo usuário.
- **Modal de trabalho** da ideia aprovada em janela cheia (tela cheia no
  celular), fechando de volta ao mesmo ponto do quadro.
- **Shorts fora das sugestões**: coleta só de vídeo longo, descarte no
  servidor antes de gravar (URL `/shorts/` ou duração até 180s),
  duração guardada e exibida no card (migração 0007).
- **Overlay na busca manual de tendências** com etapas/tempo,
  minimizável sem bloquear a tela; correções estruturais anti-piscar
  (fatias memoizadas, identidade estável de dados/imagens).
- **Históricos em accordions**: publicadas no Quadro, SEOs salvas e
  variantes de SEO, respondidos/ignorados no Engajamento.
- **Player embutido removido**: card mostra só a thumbnail e abre o
  vídeo no YouTube.
- **Métricas do canal em cards** a partir de dados estruturados, com
  estatísticas por vídeo; campo não retornado pela API fica ausente/
  marcado, nunca estimado.
- Handler privilegiado de leitura mínima (`server/src/privileged.ts`):
  lê só os bytes de pose/referência de thumbnail do armazenamento do
  próprio painel para o agente gerar a thumb; nenhuma escrita.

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
