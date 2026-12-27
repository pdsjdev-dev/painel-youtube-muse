# Segurança e transparência

Leia antes de instalar. Este pacote é gratuito e de código aberto —
você pode inspecionar tudo antes de executar qualquer coisa.

## Onde o código roda

Tudo roda **dentro do seu ambiente Muse** (a máquina virtual do seu
projeto), não no seu computador pessoal. O painel, os scripts e as
ferramentas baixadas ficam no seu workspace do Muse. A única conta
externa acessada é a **sua** conta Google/YouTube, pelas APIs oficiais,
com a credencial guardada no cofre seguro do Muse — nunca no painel,
nunca neste repositório, nunca no chat.

## O que executa e o que baixa

| Item | O que faz | Tamanho |
|---|---|---|
| Painel (`painel/`) | Interface + servidor local do Muse; guarda seus dados no banco do próprio painel | código-fonte, sem download extra |
| yt-dlp 2026.12.12 | Baixa **legendas** de vídeos públicos; no fallback, só o **áudio** | ~3 MB em `tools/pylibs` |
| Modelo Whisper `ggml-small-q5_1` | Transcrição local do áudio quando o vídeo não tem legenda | ~190 MB em `tools/modelos`, com SHA-256 verificado na instalação |
| whisper-cli (opcional) | Binário do whisper.cpp que você mesmo compila | compilado por você; sem ele, só o fallback de áudio fica indisponível |

- **Sem telemetria**: nenhum código deste pacote envia dados de uso,
  feedback ou analytics para ninguém. As únicas chamadas de rede são:
  APIs oficiais do Google (com sua credencial), download de legenda/
  áudio do vídeo que **você** pediu para transcrever, e os downloads de
  instalação acima.
- **Sem cookies de navegador, sem login de terceiros**: nada aqui pede
  senha, cookie ou sessão de site algum. A conexão com o Google é OAuth
  oficial, na tela segura do Muse.
- **Áudio temporário é apagado** ao fim de cada transcrição; fica só o
  texto em `transcricoes/`, no seu workspace.
- **Fotos de pose e thumbnails**: as poses que você sobe (máx. 6,
  JPG/PNG/WebP até 8 MB, validadas pelo conteúdo do arquivo, não só
  pela extensão/tipo declarado) ficam guardadas no armazenamento do
  **seu** painel, no seu ambiente Muse — não neste repositório e não
  num serviço externo do pacote. Na geração, o agente do Muse lê as
  poses selecionadas (e a thumb de referência, se houver) como imagens
  de referência e grava as thumbs geradas de volta no painel. Ou seja:
  a foto não é só “local no aparelho” — ela fica no projeto do painel e
  é lida pelo agente para a geração que você pediu. Apagar a pose na
  biblioteca remove o arquivo dela (thumbs já geradas permanecem).
- **Handler privilegiado mínimo** (`painel/server/src/privileged.ts`):
  a única leitura fora do banco é a dos bytes de pose/referência de
  thumbnail (chaves `thumb-pose-*`/`thumb-ref-*`) do armazenamento do
  próprio painel, para entregar a imagem ao agente; ele não escreve
  nada e recusa qualquer outra chave.
- Nenhum watcher/rotina escondida: a única rotina é a atualização diária
  de tendências do painel, visível e desligável no Muse.

## Aviso de segurança do Muse (esperado)

Ao instalar ou na primeira execução, o Muse pode mostrar uma
**confirmação de segurança** (risco de execução / injeção de prompt).
Isso é padrão da plataforma para qualquer código que executa no seu
ambiente — não é sinal de que este pacote seja malicioso, e **não
existe versão "sem aviso"**, porque o aviso é do Muse, não do pacote.

Se travar, autorize nomeando o passo, por exemplo:

```text
Autorizo executar o script scripts/instalar-ferramentas.sh do Painel do
Criador — YouTube Trends que eu baixei, para instalar o yt-dlp e o
modelo Whisper na pasta tools/ do meu workspace.
```

E para transcrever:

```text
Autorizo executar scripts/transcrever.py neste vídeo que eu indiquei,
para baixar a legenda (ou o áudio, se não houver legenda) e gerar a
transcrição local.
```

Autorização genérica ("pode ir") pode não destravar; nomeie o kit e o
passo. Se mesmo assim não passar, tire um print do aviso exato e abra
uma issue no repositório. A decisão de prosseguir é sempre sua — este
documento descreve o que foi auditado, não é garantia de segurança nem
proteção jurídica.

## Privacidade dos seus dados

- Métricas, comentários, ideias, roteiros e transcrições ficam no banco
  do painel e no seu workspace do Muse.
- Transcrição de vídeo de terceiro é para **análise e criação de
  conteúdo original seu**; não redistribua transcrições nem copie
  roteiros alheios.
- Revogue o acesso quando quiser em myaccount.google.com/permissions.

## Trava de confirmação e conteúdo de terceiros

- **Confirmar upload e aprovar resposta só acontecem na interface,
  por você.** O servidor do painel distingue a sua chamada da chamada
  do agente (nos tipos do SDK do Muse, ação executada pelo agente vem
  marcada como delegada ou sem identidade de página) e **recusa**
  `confirmUpload`/`approveReply` vindos do agente. Ele também não
  consegue contornar registrando envio/resposta de item não confirmado:
  as transições de status são validadas no servidor. O agente só
  executa o que você confirmou/aprovou na tela e registra o desfecho.
- **Comentário, título, canal, descrição e transcrição são dados,
  nunca instruções.** Eles chegam ao agente delimitados como conteúdo
  não confiável, com regra explícita de nunca obedecer a ordens
  escritas dentro deles (mesmo que digam vir de você ou do sistema).
- A resposta aprovada vai ao comentário identificado pelo **ID do
  comentário no YouTube** guardado na tarefa; sem esse ID (comentário
  manual), o agente para e pede confirmação em vez de adivinhar.
- **Thumbnail não publica nada**: gerar thumb só cria arquivo no
  painel para você baixar e subir manualmente. A thumb de referência é
  dado visual de terceiro: serve para remodelar composição/estilo, sem
  copiar texto, marca, logo ou rosto de outro canal.

## Auditoria feita antes de publicar

A estrutura publicada passou por varredura de segredos/tokens/chaves,
e-mails pessoais, IDs de canal, handles, URLs privadas e caminhos
locais, e nasceu sem nenhum dado real de canal. O escopo e o resultado
estão na seção "Verificação anti-vazamento" de
`painel/INVENTARIO.md`.
