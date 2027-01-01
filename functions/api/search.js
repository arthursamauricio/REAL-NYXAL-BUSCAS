// ============================================================================
// Cloudflare Pages Function: /api/search
// Varredura Web Real (Google Shopping BR via SERPER_API_KEY ou Gemini Search)
// Configure SERPER_API_KEY e/ou GEMINI_API_KEY em:
// Cloudflare Pages -> Settings -> Environment variables
// ============================================================================

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim();
  const budget = Number(url.searchParams.get('budget') || 0);
  const category = url.searchParams.get('category') || 'todos';

  const jsonHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=120'
  };

  if (!q) {
    return new Response(JSON.stringify({ items: [], summary: '' }), {
      status: 200,
      headers: jsonHeaders
    });
  }

  const serperKey = env.SERPER_API_KEY;
  const geminiKey = env.GEMINI_API_KEY;

  // 1. Google Shopping Brasil real via Serper.dev
  if (serperKey) {
    try {
      const r = await fetch('https://google.serper.dev/shopping', {
        method: 'POST',
        headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q, gl: 'br', hl: 'pt-br', num: 12 })
      });
      if (r.ok) {
        const data = await r.json();
        let items = (data.shopping || [])
          .filter((s) => s.link && /^https:\/\//i.test(s.link))
          .map((s, idx) => {
            const rawPrice = String(s.price || '').replace(/[^\d,]/g, '').replace(',', '.');
            const price = Math.round(parseFloat(rawPrice) || 0);
            return {
              id: `serper-${idx}-${Date.now()}`,
              title: s.title,
              category: category === 'todos' ? 'eletronicos' : category,
              brand: s.source || 'Loja externa',
              price,
              oldPrice: 0,
              rating: Number(s.rating) || 0,
              reviews: Number(s.ratingCount) || 0,
              store: s.source || 'Loja externa',
              url: s.link,
              image: s.imageUrl || '',
              specs: [s.delivery || 'Entrega informada no site', `Fonte: ${s.source || 'Google Shopping'}`],
              aiReason: `Encontrado em ${s.source || 'loja externa'} na varredura ao vivo`,
              isLiveWeb: true
            };
          });

        if (budget > 0) {
          const inBudget = items.filter((i) => i.price > 0 && i.price <= budget);
          if (inBudget.length > 0) items = inBudget;
        }
        items.sort((a, b) => (a.price || 9e9) - (b.price || 9e9));
        const stores = [...new Set(items.slice(0, 5).map((i) => i.store))].join(', ');
        return new Response(
          JSON.stringify({
            source: 'google-shopping',
            summary: items.length
              ? `Encontramos "${q}" em ${stores}${budget > 0 ? ` dentro do teto de R$ ${budget.toLocaleString('pt-BR')}` : ''}.`
              : `Nenhuma oferta exata encontrada no Google Shopping para "${q}".`,
            items: items.slice(0, 8)
          }),
          { status: 200, headers: jsonHeaders }
        );
      }
    } catch {
      // fallback para Gemini Search
    }
  }

  // 2. Gemini API oficial com Google Search Grounding
  if (geminiKey) {
    try {
      const budgetText = budget > 0 ? `com orçamento máximo de R$ ${budget.toLocaleString('pt-BR')}` : '';
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `Encontre onde comprar "${q}" no Brasil ${budgetText}. Resuma em 2 frases diretas os sites e faixas de preço encontradas.` }] }],
            tools: [{ google_search: {} }],
            generationConfig: { maxOutputTokens: 220, temperature: 0.2 }
          })
        }
      );
      if (r.ok) {
        const data = await r.json();
        const cand = data?.candidates?.[0];
        const summary = cand?.content?.parts?.map((p) => p.text || '').join(' ').trim() || '';
        const chunks = cand?.groundingMetadata?.groundingChunks || [];
        const items = chunks
          .filter((c) => c.web?.uri && /^https:\/\//i.test(c.web.uri))
          .slice(0, 6)
          .map((c, idx) => {
            let host = 'Site externo';
            try { host = new URL(c.web.uri).hostname.replace(/^www\./, ''); } catch {}
            return {
              id: `gem-${idx}-${Date.now()}`,
              title: c.web.title || `${q} — ${host}`,
              category: category === 'todos' ? 'eletronicos' : category,
              brand: host,
              price: 0,
              oldPrice: 0,
              rating: 0,
              reviews: 0,
              store: host,
              url: c.web.uri,
              image: '',
              specs: ['Resultado real da varredura web', 'Confira preço final no site'],
              aiReason: `Encontrado em ${host}`,
              isLiveWeb: true
            };
          });
        return new Response(JSON.stringify({ source: 'gemini-search', summary, items }), {
          status: 200,
          headers: jsonHeaders
        });
      }
    } catch {
      // sem resposta
    }
  }

  return new Response(JSON.stringify({ source: 'static-fallback', summary: '', items: [] }), {
    status: 200,
    headers: jsonHeaders
  });
}
