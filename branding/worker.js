// Modelo genérico de página inicial + política de privacidade para o
// branding do app OAuth no Google Cloud. Publique onde quiser (ex.:
// Cloudflare Workers) trocando os textos marcados com [COLCHETES] pelos
// seus dados. O Google exige essas duas URLs para publicar o app em
// produção. Não coloque nenhum segredo aqui.

const NOME_APP = "[Nome do seu app, ex.: Painel do Criador]";
const EMAIL_SUPORTE = "[seu-email-de-suporte@exemplo.com]";

const pagina = (titulo, corpo) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo} — ${NOME_APP}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6;color:#222}</style>
</head><body>${corpo}</body></html>`;

const HOME = pagina("Início", `
<h1>${NOME_APP}</h1>
<p>Painel pessoal de criador para YouTube: tendências, ideias, roteiros,
SEO, métricas do canal e engajamento, usando as APIs oficiais do Google
(YouTube Data API v3 e YouTube Analytics API).</p>
<p>Nada é publicado nem respondido sem a confirmação explícita do dono do
canal para cada item.</p>
<p><a href="/privacidade">Política de Privacidade</a> ·
Suporte: ${EMAIL_SUPORTE}</p>`);

const PRIVACIDADE = pagina("Política de Privacidade", `
<h1>Política de Privacidade — ${NOME_APP}</h1>
<p>Este aplicativo é de uso pessoal do dono do canal e acessa a conta do
YouTube dele apenas para operar o painel em seu benefício: ler métricas,
vídeos e comentários, e executar ações que ele confirmar explicitamente
(como responder um comentário aprovado ou enviar um vídeo confirmado).</p>
<ul>
<li>Credenciais ficam em cofre seguro e nunca são exibidas no painel.</li>
<li>Nenhum dado é vendido, compartilhado ou usado para publicidade.</li>
<li>Nada é publicado ou respondido sem confirmação do dono, item a item.</li>
<li>O acesso pode ser revogado a qualquer momento em
myaccount.google.com/permissions; para exclusão de dados locais, basta
apagar o painel/projeto ou escrever para ${EMAIL_SUPORTE}.</li>
</ul>
<p>Suporte: ${EMAIL_SUPORTE}</p>`);

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const html = url.pathname === "/privacidade" ? PRIVACIDADE : HOME;
    return new Response(html, {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  },
};
