# Real Nyxal Buscas

Buscador inteligente por orçamento com varredura web, redirecionamento seguro em HTTPS e Termos de Uso com isenção de responsabilidade.

## Estrutura do Projeto
- `index.html` — interface principal, modais (redirecionamento, detalhes, comparador, chat, IA e Termos de Uso).
- `styles.css` — design editorial sóbrio (tema escuro e claro).
- `data.js` — catálogo de referência e categorias.
- `ai-engine.js` — parser de orçamento/intenção em português, links diretos de menor preço e integração com `/api/search` / Gemini Search.
- `app.js` — controlador frontend completo (cookies, aviso anti-golpe, favoritos, comparador, voz, chat).
- `assets/` — mascote gato cinza, logo NYXAL BUSCAS (claro/escuro) e favicon em PNG transparente.
- `functions/api/search.js` — **Cloudflare Pages Function** gratuita para varredura web ao vivo em `/api/search`.
- `_headers`, `.htaccess`, `vercel.json`, `netlify.toml` — cabeçalhos de segurança e força HTTPS.

## Deploy Gratuito no Cloudflare Pages (Recomendado)
1. Acesse o painel da **Cloudflare** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Selecione o repositório `REAL-NYXAL-BUSCAS`.
3. Configuração de build:
   - **Framework preset:** `None`
   - **Build command:** *(deixe em branco)*
   - **Build output directory:** `/`
4. Clique em **Save and Deploy**. A Cloudflare aplica `_headers` e publica automaticamente `functions/api/search.js` na rota `/api/search` (plano gratuito inclui 100.000 requisições/dia).
5. *(Opcional — para ativar a varredura web ao vivo sem expor chaves no navegador)*: em **Settings → Environment variables**, adicione:
   - `SERPER_API_KEY` (Google Shopping BR real via serper.dev) e/ou
   - `GEMINI_API_KEY` (Google Search Grounding via Google AI Studio).
   Depois faça um novo deploy para ativar as variáveis.

## Teste Local
```bash
python3 -m http.server 8765
```
Acesse `http://localhost:8765/`.
