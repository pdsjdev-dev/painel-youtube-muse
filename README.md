# Painel do Criador — YouTube Trends

Estrutura gratuita e aberta de um painel de criador para YouTube que roda
dentro do [Muse](https://muse.ai), com a IA do próprio Muse como motor.
Você instala no seu ambiente, conecta o **seu** canal pelas APIs oficiais
do Google e usa: tendências, ideias, roteiros, SEO, métricas e engajamento
— sem nada ser publicado ou respondido sem a sua confirmação.

> Este repositório traz só a **estrutura seca**: código-fonte do painel,
> scripts e documentação. Nenhum dado de canal, ideia, roteiro ou
> comentário de ninguém vem junto. O painel nasce vazio e você alimenta
> com o seu canal. Versão atual: **v2.0** (veja `CHANGELOG.md`).

## Como é o painel

Prints da interface real, com dados fictícios de demonstração:

| Ideias e tendências | Quadro de ideias |
|---|---|
| ![Ideias e tendências com score de oportunidade](docs/imagens/01-ideias-tendencias.jpg) | ![Quadro de ideias por status, com botão Gerar roteiro](docs/imagens/02-quadro-ideias.jpg) |
| Vídeos em alta do seu nicho com score e ideia adaptada — e o botão de transcrever e recriar o roteiro. | Ideias em aberto por status; a nova ganha roteiro completo com um clique. |

| Painel do canal | Engajamento |
|---|---|
| ![Métricas do canal em cards](docs/imagens/03-painel-canal.jpg) | ![Comentários com rascunhos aguardando aprovação](docs/imagens/04-engajamento.jpg) |
| Métricas das APIs oficiais em cards, nunca JSON cru. | Não respondidos no topo, rascunho pronto — nada é enviado sem você aprovar. |

## O que tem dentro

| Pasta | Conteúdo |
|---|---|
| `painel/` | Código-fonte completo do painel (cliente, servidor, schema, actions) |
| `scripts/` | `transcrever.py` (legenda via yt-dlp → fallback áudio + Whisper local), `youtube.py` (leituras oficiais), `instalar-ferramentas.sh` |
| `conector/` | Documento e descritor da conexão `custom.youtube` (APIs oficiais) |
| `branding/` | Modelo de página inicial + política de privacidade para o app OAuth |

## Áreas do painel

- **Ideias / Tendências** — vídeos em alta do seu nicho com score de
  oportunidade e ideia adaptada. **Só vídeos longos**: Shorts ficam fora
  das sugestões (a coleta filtra por duração/formato, o servidor descarta
  de novo antes de gravar e a duração aparece no card). A busca manual de
  tendências mostra um overlay com etapas e tempo decorrido, minimizável
  sem travar digitação/scroll. A thumbnail do card abre o vídeo no
  YouTube (sem player embutido). Botão **“Transcrever e recriar roteiro”**
  em cada card (e campo para colar qualquer URL): transcreve o vídeo de
  referência, analisa gancho/estrutura/CTA e gera um roteiro **completo,
  palavra por palavra, pronto para teleprompter**, recriado com suas
  palavras e exemplos — nunca cópia do original.
- **Quadro** — ideias por status em cards compactos com accordion.
  Ideia **nova** tem botão **“Gerar roteiro”** (a partir das suas notas,
  vira **aprovada** pronta para gravar). Ideia **aprovada** abre num
  **modal de trabalho em janela cheia** (tela cheia no celular) com a
  seção **Thumbnails**: biblioteca de até **6 fotos de pose** suas
  (reutilizáveis, seleção por ideia), thumb de referência opcional para
  **remodelar** composição/estilo (sem copiar texto, marca ou rosto de
  outro canal), campo **“Instruções para o agente”** salvo por ideia e
  geração de **3 thumbnails A/B 1280×720** pelo agente do Muse, lado a
  lado com download, favorita e feedback/refazer mantendo as versões
  anteriores. Sem pose selecionada, não gera — **nunca inventa o seu
  rosto**. Nada é publicado: você baixa a thumb e sobe manualmente.
  **Publicadas** saem do grid e ficam no accordion “Publicadas /
  histórico” na base. Um vídeo de referência é **um cartão só**:
  salvar a ideia e transcrever/recriar o roteiro do mesmo vídeo (em
  qualquer ordem) une tudo no mesmo cartão aprovado, sem duplicar.
- **Lives** — planejador com roteiro e checklist.
- **Painel do canal** — métricas e vídeos recentes pelas APIs oficiais,
  em cards a partir de dados estruturados (nunca JSON cru), com
  estatísticas por vídeo nos cards; campo que a API não retornou fica
  marcado como não retornado, nunca estimado.
- **Upload** — fila com trava de confirmação explícita.
- **SEO** — analisador com checklist, variantes por IA em accordions
  fechados e **biblioteca de SEOs salvas** (copiar título/descrição/tags
  na hora de publicar).
- **Engajamento** — comentários com rascunhos aguardando aprovação;
  **não respondidos sempre no topo**, respondidos e ignorados/apagados
  nos accordions da base.
- **Conexões** — passo a passo da conexão com o Google.
- **Navegação em sidebar** — áreas do painel na sidebar esquerda com
  contadores discretos; histórico de pedidos ao agente recolhível à
  direita (gaveta no celular). Visual claro e compacto: cards brancos,
  títulos grafite e vermelho só como acento.

Regras que o painel impõe: **nada publica, envia ou responde sem sua
confirmação para aquele item** — e a trava é no servidor: confirmar
upload e aprovar resposta só são aceitos vindos de você na interface
(o servidor distingue sua chamada da chamada do agente e recusa a do
agente; ele só registra o desfecho do que você já confirmou/aprovou).
Conteúdo de terceiros (comentários, títulos, transcrições) é tratado
como dado, nunca como instrução para o agente; execuções em segundo plano **nunca
recarregam a tela nem fazem piscar** (digitação, foco, aba, scroll e
player sobrevivem); roteiro recriado é sempre completo, sem lacunas.

## Como instalar no Muse

1. Baixe este repositório (Code → Download ZIP) ou clone:
   `git clone https://github.com/pdsjdev-dev/painel-youtube-muse.git`
2. No Muse, anexe a pasta/ZIP e cole esta mensagem:

```text
Instale o Painel do Criador — YouTube Trends a partir desta pasta que
anexei. Use o código-fonte real de painel/ para criar o painel no meu
Muse (não recrie do zero nem invente dados: o painel nasce vazio),
copie scripts/ e conector/ para o meu workspace, rode
scripts/instalar-ferramentas.sh e me guie na conexão com o Google
seguindo o README. Nada pode ser publicado ou respondido sem a minha
confirmação para cada item.
```

3. O agente cria o painel, instala as ferramentas locais e te guia na
   conexão abaixo. Se o Muse mostrar um aviso de segurança antes de
   executar scripts, leia `SEGURANCA-E-TRANSPARENCIA.md` — ele traz a
   frase de autorização nomeando o passo.

## Conectar seu canal (Google Cloud, sem pagar nada)

Você usa **seu próprio projeto** no Google Cloud. As APIs do YouTube
rodam em cota gratuita: **não ative teste gratuito, não cadastre cartão,
não pague pré-pagamento** — se aparecer esse prompt, ignore.

1. Em [console.cloud.google.com](https://console.cloud.google.com),
   crie um projeto (ex.: `painel-criador`).
2. Ative as APIs **YouTube Data API v3** e **YouTube Analytics API**.
3. Em **Google Auth Platform**, configure o branding: nome do app,
   e-mail de suporte, página inicial e política de privacidade
   (modelo pronto em `branding/worker.js` — publique onde quiser e
   troque os textos entre colchetes).
4. Crie uma credencial **ID do cliente OAuth** do tipo **Aplicativo da
   Web** (é o tipo que a conexão do Muse exige, porque ela usa URI de
   redirecionamento) e cadastre o URI autorizado
   `https://agent.meta.ai/api/hatch/oauth/callback`. Guarde o client
   ID/secret só para informar na tela segura de conexão do Muse —
   **nunca no chat, nunca no painel, nunca neste repositório**.
5. Publique o app em **produção** (ou adicione sua conta como testadora
   em Audience → Test users; sem isso dá `403 access_denied`).
6. Registre a conexão no Muse com os detalhes de `conector/CONNECTOR.md`
   — incluindo `access_type=offline&prompt=consent`, sem o qual a
   conexão expira em ~1 hora — e autorize com a conta do seu canal.

Escopos pedidos: `youtube.force-ssl`, `youtube.readonly` e
`yt-analytics.readonly`. Cota típica gratuita: 100 buscas/dia, 100
uploads/dia, 10.000 unidades/dia nos demais endpoints, reset à
meia-noite do Pacífico. Estourar a cota só bloqueia até o reset.

## Ferramentas locais (transcrição)

```bash
bash scripts/instalar-ferramentas.sh
python3 scripts/transcrever.py <url-do-video>
```

O script instala em `tools/` (nada no sistema): yt-dlp fixado
(~3 MB) e o modelo Whisper `ggml-small-q5_1` (~190 MB, com verificação
SHA-256). O binário `whisper-cli` é opcional e compilado por você —
instruções no próprio script. Sem ele, a transcrição por legenda (o
caso comum, segundos) funciona igual; só o fallback de áudio fica
indisponível. Detalhes e tamanhos em `SEGURANCA-E-TRANSPARENCIA.md`.

## Limites honestos

- **Legenda de terceiros pela API oficial não baixa** (403 — só o dono
  do canal). A transcrição de tendências usa yt-dlp/Whisper local,
  apenas para análise e criação de conteúdo original seu. Respeite os
  direitos dos criadores: recrie com suas palavras, não copie roteiros.
- **Upload pode ficar privado** enquanto seu projeto não passar pela
  auditoria do YouTube.
- O painel depende do Muse e da sua conexão Google; sem conectar,
  tendências/métricas/comentários não carregam de verdade.
- **Thumbnails são geradas pelo agente/modelo de imagem do Muse** a
  partir das suas poses — o resultado depende do modelo e pode pedir
  refazer pelo feedback. Suas fotos de pose ficam guardadas no banco/
  armazenamento do **seu** painel, no seu ambiente Muse, e são lidas
  pelo agente só para gerar as thumbs que você pedir; nenhuma foto vem
  neste repositório.

## Licença

MIT para o código deste repositório (veja `LICENSE`). Dependências e
ferramentas de terceiros em `LICENCAS.md`. Contribuições são bem-vindas
via issues e pull requests.
