# Licenças

## Código deste repositório

MIT — veja `LICENSE`. Você pode usar, modificar e redistribuir,
mantendo o aviso de copyright.

## Ferramentas e modelos (baixados na instalação, não embutidos)

| Item | Licença | Observação |
|---|---|---|
| yt-dlp | Unlicense (domínio público) | Baixado via pip em `tools/pylibs`, versão fixada no instalador |
| whisper.cpp (whisper-cli) | MIT | Você compila a partir do código-fonte; nenhum binário vem no repo |
| Pesos Whisper `ggml-small-q5_1` | MIT (OpenAI Whisper) | Baixado do Hugging Face com SHA-256 verificado; nenhum peso vem no repo |
| ffmpeg | LGPL/GPL conforme a build | Pré-requisito do ambiente, não redistribuído aqui |

Nenhum modelo AGPL ou de uso não-comercial faz parte deste pacote.
As thumbnails são geradas pelo agente/modelo de imagem do próprio
Muse no ambiente de quem instala — nenhum modelo de imagem vem
embutido ou é redistribuído neste repositório.

## Dependências do painel

As dependências do código em `painel/` estão listadas com versão no
`painel/INVENTARIO.md` e no `package.json` exportado. São bibliotecas
de código aberto de licenças permissivas (MIT/Apache-2.0/ISC ou
equivalentes); os avisos de copyright de cada uma acompanham os pacotes
instalados pelo gerenciador de pacotes no ambiente de quem instala.
Nenhuma fonte, imagem ou áudio de terceiro é redistribuído neste
repositório. O visual v2.0 carrega a fonte **Inter** (licença SIL Open
Font License 1.1) do Google Fonts em tempo de execução
(`fonts.googleapis.com`), sem embutir o arquivo da fonte no pacote;
sem rede, cai para as fontes do sistema.

## Marcas

YouTube e Google são marcas de seus donos. Este projeto não é afiliado
nem endossado pelo YouTube ou pelo Google; usa apenas as APIs oficiais
públicas, com o projeto e a credencial de cada usuário.
