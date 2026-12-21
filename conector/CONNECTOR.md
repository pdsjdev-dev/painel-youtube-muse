# YouTube (conector customizado do Painel do Criador)

Conecta o Muse ao **seu próprio canal** pelas APIs oficiais do Google:
YouTube Data API v3 e YouTube Analytics API. A credencial fica no cofre
seguro do Muse (conexão `custom.youtube`); nenhum segredo vai para o
painel, para este repositório ou para o chat.

Helper de leitura: `scripts/youtube.py` (canal, vídeos recentes, analytics).

**Regra de ouro:** nunca publicar vídeo nem responder comentário sem a
confirmação explícita do dono para aquele item específico. O painel impõe
isso com travas de confirmação.

## Registrar a conexão

Cada pessoa cria o **próprio projeto** no Google Cloud (passo a passo no
README) e registra a conexão com estes detalhes:

```json
{
  "provider": "youtube",
  "auth_scheme": "oauth2_code",
  "issuer_domain": "google.com",
  "authorization_url": "https://accounts.google.com/o/oauth2/v2/auth?access_type=offline&prompt=consent",
  "token_url": "https://accounts.google.com/o/oauth2/token",
  "token_endpoint_auth_method": "client_secret_post",
  "scopes": "https://www.googleapis.com/auth/youtube.force-ssl https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly",
  "revoke_url": "https://accounts.google.com/o/oauth2/revoke",
  "api_hosts": ["www.googleapis.com", "youtubeanalytics.googleapis.com"]
}
```

⚠️ O `?access_type=offline&prompt=consent` é essencial: sem ele o Google
não emite refresh token e a conexão expira em cerca de uma hora, sem
renovação automática.

## Custos e cota

As APIs do YouTube rodam em cota gratuita, sem faturamento: em geral
100 buscas/dia, 100 uploads/dia e 10.000 unidades/dia nos demais
endpoints, resetando à meia-noite do Pacífico. Estourar a cota só bloqueia
até o reset — não gera cobrança. **Não ative teste gratuito nem cadastre
cartão** para usar este painel.

## Leituras (helper)

```text
python3 scripts/youtube.py channel
python3 scripts/youtube.py videos <uploads_playlist> 10
python3 scripts/youtube.py analytics 28
```

## Limites honestos

- Legenda/transcrição pela API oficial só funciona para vídeos do
  **próprio canal**; para vídeos de terceiros a API retorna 403 no
  download. Por isso a transcrição de tendências usa
  `scripts/transcrever.py` (legenda via yt-dlp, fallback áudio + Whisper
  local), apenas para análise e criação de conteúdo original.
- Upload pela API pode ficar travado como **privado** enquanto o projeto
  não passar pela auditoria do YouTube. Trate upload público como não
  garantido até auditar.
- Erro 403 `access_denied` na autorização geralmente significa app OAuth
  em "Testing" sem a sua conta como testadora: adicione a conta em
  Google Auth Platform → Audience → Test users, ou publique o app em
  produção (exige página inicial e política de privacidade — modelo em
  `branding/`).
