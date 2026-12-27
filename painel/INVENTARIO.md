# Inventário — Painel do Criador (YouTube Trends), estrutura seca

Exportação do código-fonte real e completo do painel para publicação gratuita. Sem banco de dados, sem dados de canal e sem segredos: quem instalar começa do zero e configura o próprio canal/nicho na aba Conexões.

## Arquivos exportados

| Arquivo | Linhas | Bytes | O que é |
|---|---:|---:|---|
| `INVENTARIO.md` | — | — | Este inventário. |
| `bunfig.toml` | 13 | 497 | Configuração do Bun (linker/cache de install). |
| `client/build.mjs` | 10 | 361 | Build do cliente via SDK do Muse. |
| `client/index.html` | 18 | 619 | HTML de entrada do cliente. |
| `client/src/App.tsx` | 4120 | 241604 | Cliente React completo no visual v2.0: sidebar esquerda com as áreas (Ideias, Quadro, Lives, Painel, Upload, SEO, Engajamento, Conexões) e contadores, cards brancos compactos, pedidos ao agente recolhíveis; sem player embutido (thumbnail abre o YouTube); overlay minimizável na busca manual de tendências; modal de trabalho da ideia aprovada em janela cheia com seção Thumbnails (biblioteca de poses, referência, 3 thumbs A/B, feedback/refazer, instruções por ideia); accordions de histórico (publicadas, SEOs salvas/variantes, respondidos/ignorados); métricas do canal em cards estruturados com estatísticas por vídeo; anti-piscar estrutural (fatias memoizadas, identidade estável, rascunhos locais). |
| `client/src/api.ts` | 20 | 935 | Cliente RPC tipado das actions. |
| `client/src/globals.d.ts` | 1 | 24 | Declarações globais de tipos (CSS). |
| `client/src/main.tsx` | 28 | 1151 | Bootstrap React (QueryClient do SDK, raiz do Space). |
| `client/src/theme.css` | 101 | 4486 | Estilos/tema v2.0: fundo claro com grade de pontos discreta, cards brancos compactos com sombra leve, títulos grafite, vermelho só como acento mínimo, toasts/drawer sem deslocar layout. |
| `client/tsconfig.json` | 15 | 430 | TypeScript do cliente. |
| `drizzle/0001_initial.sql` | 11 | 265 | Migração inicial do scaffold (tabelas temporárias, removidas na 0002). |
| `drizzle/0002_youtube_panel.sql` | 21 | 2539 | Migração das tabelas do painel. |
| `drizzle/0003_seo_saved_library.sql` | 10 | 297 | Migração da biblioteca de SEOs salvas. |
| `drizzle/0004_transcricoes_e_roteiros_recriados.sql` | 15 | 489 | Migração de transcrições e roteiros recriados. |
| `drizzle/0005_engagement_youtube_comment_id.sql` | 5 | 338 | Migração: ID do comentário no YouTube na tabela de engajamento (preserva dados existentes). |
| `drizzle/0006_thumbnails_poses_e_versoes.sql` | 46 | 1539 | Migração: biblioteca de poses, seleção por ideia, thumbnails versionadas e thumb de referência. |
| `drizzle/0007_trend_duration_seconds.sql` | 1 | 56 | Migração: duração (segundos) das tendências, para excluir Shorts. |
| `drizzle/0008_instrucoes_thumbs_por_ideia.sql` | 1 | 74 | Migração: instruções de thumbnail salvas por ideia. |
| `drizzle/meta/_journal.json` | 62 | 1261 | Journal das migrações Drizzle (0001–0008). |
| `package.json` | 30 | 929 | Dependências e scripts (sanitizado: ver abaixo). |
| `refresh-diario-tendencias.json` | 21 | 869 | Definição genérica do refresh diário de tendências (ação refreshTrends, janela da manhã, fuso do usuário) para instalar no agendador do Muse. |
| `server/src/actions.ts` | 1825 | 129441 | Todas as actions do servidor + instruções ao agente (tendências só de vídeo longo com descarte de Shorts, painel do canal com métricas estruturadas, SEO, engajamento com aprovação, upload confirmado, transcrição+roteiro recriado, roteiro a partir da ideia, thumbnails A/B a partir das poses; um vídeo de referência é um cartão só no Quadro — salvar ideia e transcrever/recriar roteiro do mesmo vídeo une no mesmo cartão aprovado, sem duplicar). Regras: nada publica/responde sem confirmação do dono na interface (trava no servidor, agente recusado); conteúdo de terceiros é dado não confiável delimitado, nunca instrução; sem pose selecionada não gera rosto inventado; roteiro sempre reescrita completa teleprompter, sem lacunas; APIs oficiais do Google, segredos nunca no banco. |
| `server/src/privileged.ts` | 92 | 4103 | Handler privilegiado de leitura mínima: lê só os bytes de pose/referência de thumbnail (`thumb-pose-*`/`thumb-ref-*`) do armazenamento do próprio painel para o agente gerar a thumb; nenhuma escrita, qualquer outra chave é recusada. O contrato gerado (`server/.generated/`) é regenerado pelo runtime na instalação e não é exportado. |
| `server/src/schema.ts` | 142 | 8111 | Schema Drizzle: settings, trends (com duração), ideas (com instruções de thumb), lives, uploads, engagement, requests, channel_state, seo_results, seo_saved, transcriptions, thumb_poses, idea_thumb_poses, thumbnails, thumb_references. |
| `server/tsconfig.json` | 14 | 343 | TypeScript do servidor. |
| `space.json` | 8 | 412 | Metadados do Space (nome, slug, runtime, entry, platformVersion). |
| `tsconfig.base.json` | 24 | 635 | TypeScript base compartilhado. |

## Dependências (package.json)

Diretas:

| Pacote | Versão | Licença conhecida |
|---|---|---|
| `@hatch/space-sdk` (fornecido pelo runtime do Muse; não é pacote público do npm) | 0.21.1 | não declarada no package.json |
| `@tanstack/react-query` | 5.100.10 | MIT |
| `drizzle-orm` | 0.45.2 | Apache-2.0 |
| `lucide-react` | 0.469.0 | ISC |
| `react` | 19.2.5 | MIT |
| `react-dom` | 19.2.5 | MIT |
| `recharts` | 2.15.3 | MIT |
| `zod` | 4.4.3 | MIT |
| `@types/bun` | 1.4.2 | MIT |
| `@types/react` | 19.2.14 | MIT |
| `@types/react-dom` | 19.2.3 | MIT |
| `tailwindcss` | 4.1.13 | MIT |
| `tailwindcss-safe-area` | 1.3.0 | MIT |
| `typescript` | 5.6.3 | Apache-2.0 |

Transitivas resolvidas na instalação original (não exportadas; o instalador resolve de novo):

| Pacote | Versão | Licença conhecida |
|---|---|---|
| `@babel/runtime` | 7.29.10 | MIT |
| `@libsql/client` | 0.14.0 | MIT |
| `@libsql/core` | 0.14.0 | MIT |
| `@libsql/hrana-client` | 0.7.0 | MIT |
| `@libsql/isomorphic-fetch` | 0.3.1 | MIT |
| `@libsql/isomorphic-ws` | 0.1.5 | MIT |
| `@libsql/linux-x64-gnu` | 0.4.7 | MIT |
| `@libsql/linux-x64-musl` | 0.4.7 | MIT |
| `@neon-rs/load` | 0.0.4 | MIT |
| `@tanstack/query-core` | 5.100.10 | MIT |
| `@types/d3-array` | 3.2.2 | MIT |
| `@types/d3-color` | 3.1.3 | MIT |
| `@types/d3-ease` | 3.0.2 | MIT |
| `@types/d3-interpolate` | 3.0.4 | MIT |
| `@types/d3-path` | 3.1.1 | MIT |
| `@types/d3-scale` | 4.0.9 | MIT |
| `@types/d3-shape` | 3.2.0 | MIT |
| `@types/d3-time` | 3.0.4 | MIT |
| `@types/d3-timer` | 3.0.2 | MIT |
| `@types/node` | 26.6.5 | MIT |
| `@types/ws` | 8.18.2 | MIT |
| `bun-plugin-tailwind` | 0.0.15 | MIT |
| `bun-types` | 1.4.2 | MIT |
| `clsx` | 2.1.1 | MIT |
| `csstype` | 3.2.3 | MIT |
| `d3-array` | 3.2.4 | ISC |
| `d3-color` | 3.1.0 | ISC |
| `d3-ease` | 3.0.1 | BSD-3-Clause |
| `d3-format` | 3.1.2 | ISC |
| `d3-interpolate` | 3.0.1 | ISC |
| `d3-path` | 3.1.0 | ISC |
| `d3-scale` | 4.0.2 | ISC |
| `d3-shape` | 3.2.0 | ISC |
| `d3-time` | 3.1.0 | ISC |
| `d3-time-format` | 4.1.0 | ISC |
| `d3-timer` | 3.0.1 | ISC |
| `data-uri-to-buffer` | 4.0.1 | MIT |
| `decimal.js-light` | 2.5.1 | MIT |
| `detect-libc` | 2.0.2 | Apache-2.0 |
| `dom-helpers` | 5.2.1 | MIT |
| `eventemitter3` | 4.0.7 | MIT |
| `fast-equals` | 5.4.5 | MIT |
| `fetch-blob` | 3.2.0 | MIT |
| `formdata-polyfill` | 4.0.10 | MIT |
| `internmap` | 2.0.3 | ISC |
| `js-base64` | 3.9.4 | BSD-3-Clause |
| `js-tokens` | 4.0.0 | MIT |
| `libsql` | 0.4.7 | MIT |
| `lodash` | 4.18.1 | MIT |
| `loose-envify` | 1.4.0 | MIT |
| `node-domexception` | 1.0.0 | MIT |
| `node-fetch` | 3.3.2 | MIT |
| `object-assign` | 4.1.1 | MIT |
| `promise-limit` | 2.7.0 | ISC |
| `prop-types` | 15.8.1 | MIT |
| `react-is` | 18.3.1 | MIT |
| `react-smooth` | 4.0.4 | MIT |
| `react-transition-group` | 4.4.5 | BSD-3-Clause |
| `recharts-scale` | 0.4.5 | MIT |
| `scheduler` | 0.27.0 | MIT |
| `tiny-invariant` | 1.3.3 | MIT |
| `undici-types` | 8.9.0 | MIT |
| `victory-vendor` | 36.9.2 | MIT AND ISC |
| `web-streams-polyfill` | 3.3.3 | MIT |
| `ws` | 8.22.0 | MIT |

## O que foi removido ou generalizado

- Banco de dados, blobs/thumbnails guardadas e qualquer dado real (tendências, ideias, roteiros, transcrições, comentários, métricas do canal, pedidos ao agente, SEOs salvas): **não exportados**. As migrações criam as tabelas vazias.
- Handle do canal do autor e nicho pessoal do autor (defaults em `server/src/actions.ts` e fallback em `client/src/App.tsx`): viraram placeholders neutros configuráveis (`@seucanal` e texto pedindo configuração na aba Conexões). Região padrão `BR` mantida como padrão pt-BR configurável.
- Nicho fixo embutido no prompt de rascunho de resposta a comentário: agora lê o nicho configurado nas settings, como o restante do painel.
- Exemplos de placeholder com o nicho do autor (ideia, live, tags de upload, palavra-chave de SEO): generalizados para exemplos neutros.
- Caminho local do script de transcrição na instrução ao agente: virou placeholder `<pasta-dos-scripts>/transcrever.py` — quem instala aponta para onde colocou os scripts genéricos do repositório.
- Função de limpeza única ligada a uma ideia real do autor (título pessoal no código) e sua chamada em `getState`: removidas — era correção pontual de dado pessoal, não funcionalidade do produto. O restante do fluxo de roteiro de ideia ficou intacto.
- Backfill único de durações medidas de tendências reais do autor (IDs de vídeos dele no código) e sua chamada em `getState`: removidos na v1.2 pelo mesmo motivo. A exclusão de Shorts continua completa para coletas novas (duração obrigatória na coleta + descarte no servidor).
- Números de exemplo em comentários do cliente que reproduziam métricas reais do canal do autor: trocados por valores redondos fictícios. Cor de acento/nicho citados no prompt de thumbnails: generalizados.
- Pasta temporária de trabalho das thumbs no prompt do agente: virou caminho genérico `~/workspace/painel-criador/thumbs-temp/` (criada pelo agente na geração; nenhum arquivo dela é exportado).
- Região fixa na instrução de tendências: agora usa região/período do payload do pedido.
- `package.json`: referências `file:` para caminhos locais da máquina do autor (SDK do Muse e tarball local do lucide-react) substituídas pelas versões reais instaladas (SDK 0.21.1, fornecido pelo runtime do Muse na instalação; lucide-react 0.469.0). Nome do pacote generalizado.
- Refresh diário: exportado como definição genérica (`refresh-diario-tendencias.json`), sem IDs de chat/dispositivo, sem horário exato pessoal (janela de 2h a partir das 08:00 no fuso do usuário) e sem dono pessoal.
- Nenhum segredo, token, e-mail, ID de canal, handle pessoal, URL pessoal ou caminho local do autor restou na pasta exportada (verificação abaixo).

## O que NÃO foi exportado (declarado, sem substituto inventado)

- `bun.lock` (lockfile): contém caminhos locais da máquina do autor nas entradas do SDK e do lucide-react; exportá-lo vazaria esses caminhos e não serviria em outra máquina. As versões exatas estão no `package.json` e na tabela acima; o instalador gera um lockfile novo.
- `icon.webp`: ícone do Space gerenciado pelo runtime do Muse — cada instalação gera o seu.
- Builds prontos (`client/dist*`, `server/dist`), `node_modules`, caches e arquivos de auditoria/harness: artefatos de máquina, regenerados na instalação.
- Documentos internos de construção/histórico do painel original: contêm o histórico pessoal de uso do autor; não fazem parte da estrutura do produto.
- Scripts auxiliares (transcrição yt-dlp/Whisper, helper da API do YouTube): ficam fora desta pasta do painel, na parte de scripts do repositório; a instrução ao agente referencia o script de transcrição por placeholder de caminho.

## Regras de produto preservadas no código

- Nada é publicado (vídeo, live) nem respondido (comentário) sem confirmação/aprovação do dono na interface: o servidor recusa `confirmUpload`/`approveReply` vindos do agente (distinção pelos tipos do SDK: ação do agente vem delegada ou sem identidade de página) e valida as transições de status, então registrar envio/resposta de item não confirmado também é recusado. Upload e resposta só disparam pedido ao agente depois da confirmação.
- Conteúdo de terceiros (comentários, autores, títulos, canais, descrições, transcrições) chega ao agente delimitado como dado não confiável, com regra de nunca obedecer a instruções dentro dele.
- Engajamento guarda o ID do comentário no YouTube; sem ID, o agente para e pede confirmação em vez de adivinhar.
- Roteiro (recriado de transcrição ou gerado de ideia) é sempre reescrita completa palavra por palavra, pronta para teleprompter, sem esqueleto nem lacunas; fato não confirmado vira alerta `[validar: …]` em linha separada.
- Atualização em segundo plano nunca recarrega nem pisca o painel: rascunhos, foco, cursor, aba, scroll e player sobrevivem; progresso aparece na sidebar direita de pedidos e em avisos discretos.
- Engajamento: não respondidos no topo; respondidos e ignorados/apagados em accordions fechados na base.
- Quadro: grid só com ideias em aberto; publicadas no accordion “Publicadas / histórico” na base; card compacto com accordion de conteúdo completo; botão “Gerar roteiro” nas ideias novas; ideia aprovada abre modal de trabalho em janela cheia.
- Thumbnails só em ideia aprovada, a partir de poses do próprio usuário (biblioteca de até 6, seleção por ideia): 3 variantes A/B 1280×720 geradas pelo agente do Muse, referência remodelada sem copiar texto/marca/rosto de terceiro, feedback/refazer mantendo versões, instruções salvas por ideia; sem pose selecionada a geração é recusada (nunca rosto inventado) e nada é publicado — download e upload manual pelo usuário. Fotos de pose ficam no armazenamento do painel do usuário e são lidas pelo agente só na geração pedida.
- Tendências só de vídeo longo: coleta filtra Shorts, servidor descarta URL `/shorts/` ou duração até 180s antes de gravar, duração exibida no card; busca manual com overlay minimizável e refresh automático silencioso.
- Sem player embutido: thumbnail do card abre o vídeo no YouTube. Métricas do canal em cards de dados estruturados, estatísticas por vídeo, campo não retornado marcado sem estimativa.
- APIs oficiais do Google (YouTube Data API v3 + Analytics API) com credenciais do próprio usuário fora do banco do painel; sem conexão, tendências vêm de busca web rotulada e nada é inventado.

## Verificação anti-vazamento

Varredura por grep no pacote inteiro (código, scripts, conector, branding e documentos; fora `.git` e binários de imagem) procurando nome/handle do autor, ID de canal/vídeo, e-mails pessoais, padrões de token/chave de API, domínios/URLs pessoais e caminhos locais da máquina dele: **zero ocorrências** (o único e-mail é o placeholder `[seu-email-de-suporte@exemplo.com]` do modelo de branding; o único handle é o placeholder `@seucanal`). As URLs externas são as oficiais do Google/YouTube, o callback OAuth do Muse, o repositório público e as fontes de download declaradas das ferramentas (yt-dlp/Whisper). Prints do README com dados fictícios de demonstração, sem EXIF.

Validação da v2.0 (2026-12-27): typecheck do cliente e do servidor aprovado (`tsc --noEmit`, com o contrato privilegiado gerado como na instalação; removida uma constante de estilo não usada que o typecheck apontou); bundle do servidor aprovado; scripts Python/shell e worker de branding com sintaxe conferida; migrações 0001–0008 aplicadas em banco SQLite vazio criando todas as tabelas vazias (instalação nasce sem dado nenhum; nenhuma migração nova na v2.0). O build do cliente só roda dentro do builder do Muse (o SDK recusa build manual fora dele), então ele não foi executado aqui — o typecheck completo do cliente passou e os prints do README foram renderizados do cliente do pacote com dados fictícios. Nenhuma dependência nova entrou na v2.0 (`package.json` inalterado; licenças na tabela acima, sem AGPL/não-comercial).
