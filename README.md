# Real Nyxal Buscas

Buscador inteligente por orçamento com varredura web, redirecionamento seguro em HTTPS e Termos de Uso com isenção de responsabilidade.

## Estrutura do Projeto
- `index.html` — interface principal, modais (redirecionamento, detalhes, comparador, chat, IA e Termos de Uso).
- `styles.css` — design editorial sóbrio (tema escuro e claro).
- `data.js` — catálogo de referência e categorias.
- `ai-engine.js` — parser de orçamento/intenção em português, links diretos de menor preço e integração com `/api/search` / Gemini Search.
- `app.js` — controlador frontend completo (cookies, aviso anti-golpe, favoritos, comparador, voz, chat).
- `assets/` — mascote gato cinza, logo NYXAL BUSCAS (claro/escuro) e favicon.
- `netlify.toml` e `netlify/functions/search.mjs` — backend serverless gratuito pronto para varredura web ao vivo.
- `_headers`, `.htaccess`, `vercel.json` — cabeçalhos de segurança e força HTTPS.

## Deploy Gratuito (GitHub + Netlify)
1. Suba esta pasta para um repositório no **GitHub** (pode ser privado).
2. No **Netlify** (`app.netlify.com`), clique em **Add new site → Import an existing project → GitHub** e selecione o repositório.
3. Mantenha `Publish directory = .` (o arquivo `netlify.toml` já configura o build e a função `/api/search`) e clique em **Deploy**.
4. *(Opcional — para ativar a varredura web ao vivo sem expor chaves no navegador)*: em **Site configuration → Environment variables**, adicione:
   - `SERPER_API_KEY` (Google Shopping BR real via serper.dev) e/ou
   - `GEMINI_API_KEY` (Google Search Grounding via Google AI Studio).

## Teste Local
```bash
python3 -m http.server 8765
```
Acesse `http://localhost:8765/`.
