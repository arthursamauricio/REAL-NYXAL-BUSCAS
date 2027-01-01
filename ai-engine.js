// ============================================================================
// Real Nyxal Buscas — Motor de Busca, Varredura Web e Orçamentos
// ============================================================================

(function () {
  const STOPWORDS = new Set([
    'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das',
    'em', 'no', 'na', 'nos', 'nas', 'para', 'pra', 'por', 'com', 'sem', 'ate', 'até',
    'menos', 'abaixo', 'maximo', 'máximo', 'teto', 'orcamento', 'orçamento', 'reais',
    'real', 'r$', 'que', 'quero', 'procuro', 'buscar', 'busca', 'encontrar', 'bom', 'boa',
    'melhor', 'melhores', 'barato', 'barata', 'baratos', 'e', 'ou', 'meu'
  ]);

  const CATEGORY_KEYWORDS = {
    eletronicos: ['notebook', 'laptop', 'gamer', 'celular', 'smartphone', 'iphone', 'samsung', 'galaxy', 'macbook', 'apple', 'dell', 'lenovo', 'acer', 'fone', 'headphone', 'sony', 'tablet', 'monitor', 'pc', 'computador', 'rtx'],
    imoveis: ['casa', 'apartamento', 'apto', 'imovel', 'imóvel', 'studio', 'kitnet', 'sobrado', 'terreno', 'lote', 'quartos', 'quarto', 'suite', 'suíte', 'alugar', 'aluguel', 'locacao', 'locação', 'condominio', 'condomínio'],
    viagens: ['viagem', 'viagens', 'passagem', 'passagens', 'voo', 'voos', 'pacote', 'pacotes', 'nordeste', 'maceio', 'maceió', 'florianopolis', 'florianópolis', 'buenos', 'aires', 'ferias', 'férias', 'praia'],
    hoteis: ['hotel', 'hoteis', 'hotéis', 'pousada', 'resort', 'hospedagem', 'diaria', 'diária', 'gramado', 'bonito', 'all inclusive', 'porto de galinhas'],
    casa: ['tv', 'smart tv', 'televisao', 'televisão', '4k', 'lg', 'aspirador', 'robo', 'robô', 'xiaomi', 'cafeteira', 'cafe', 'café', 'espresso', 'oster', 'geladeira', 'cozinha', 'eletro'],
    esporte: ['bicicleta', 'bike', 'eletrica', 'elétrica', 'tenis', 'tênis', 'corrida', 'nike', 'adidas', 'asics', 'mizuno', 'olympikus', 'puma', 'new balance', 'chuteira', 'academia', 'esporte', 'mobilidade', 'patinete']
  };

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function parseNumberBR(raw) {
    if (!raw) return null;
    let s = String(raw).trim().toLowerCase();
    let mult = 1;
    if (/milh[aã]o|milh[oõ]es|\bmi\b/.test(s)) {
      mult = 1000000;
      s = s.replace(/milh[aã]o|milh[oõ]es|\bmi\b/g, '');
    } else if (/mil\b|\bk\b/.test(s)) {
      mult = 1000;
      s = s.replace(/mil\b|\bk\b/g, '');
    }
    s = s.replace(/[^\d.,]/g, '');
    if (!s) return null;

    if (s.includes('.') && s.includes(',')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (s.includes(',')) {
      const parts = s.split(',');
      if (parts[1] && parts[1].length === 3 && mult === 1) {
        s = s.replace(/,/g, '');
      } else {
        s = s.replace(',', '.');
      }
    } else if (s.includes('.')) {
      const parts = s.split('.');
      if (parts[1] && parts[1].length === 3 && mult === 1) {
        s = s.replace(/\./g, '');
      }
    }
    const n = parseFloat(s);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.round(n * mult);
  }

  function extractBudgetFromQuery(query) {
    const norm = normalizeText(query);
    const patterns = [
      /(?:ate|menos de|abaixo de|maximo|max|teto|orcamento(?: de)?|por|de)\s*(?:r\$\s*)?(\d+(?:[.,]\d+)?\s*(?:milhao|milhoes|mil|k|mi)?)/i,
      /r\$\s*(\d+(?:[.,]\d+)?\s*(?:milhao|milhoes|mil|k|mi)?)/i,
      /(\d+(?:[.,]\d+)?\s*(?:milhao|milhoes|mil|k))\b/i
    ];
    for (const rx of patterns) {
      const m = norm.match(rx);
      if (m && m[1]) {
        const val = parseNumberBR(m[1]);
        if (val && val >= 50) {
          return { budget: val, matchedText: m[0] };
        }
      }
    }
    return { budget: null, matchedText: '' };
  }

  function detectCategory(normQuery) {
    let bestCat = null;
    let bestHits = 0;
    for (const [cat, words] of Object.entries(CATEGORY_KEYWORDS)) {
      let hits = 0;
      for (const w of words) {
        const nw = normalizeText(w);
        if (normQuery.includes(nw)) hits += nw.includes(' ') ? 2 : 1;
      }
      if (hits > bestHits) {
        bestHits = hits;
        bestCat = cat;
      }
    }
    return bestCat;
  }

  function detectTransaction(normQuery) {
    if (/\b(alugar|aluguel|locacao|mensal)\b/.test(normQuery)) return 'alugar';
    if (/\b(comprar|compra|venda|financiamento)\b/.test(normQuery)) return 'comprar';
    return null;
  }

  function tokenizeQuery(query, budgetMatchedText) {
    let cleaned = normalizeText(query);
    if (budgetMatchedText) {
      cleaned = cleaned.replace(normalizeText(budgetMatchedText), ' ');
    }
    return cleaned
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
  }

  function stripBudgetText(query, matchedText) {
    if (!query) return '';
    if (!matchedText) return query.trim();
    const normQ = normalizeText(query);
    const idx = normQ.indexOf(normalizeText(matchedText));
    if (idx === -1) return query.trim();
    return (query.slice(0, idx) + ' ' + query.slice(idx + matchedText.length)).replace(/\s+/g, ' ').trim();
  }

  function parseIntent(query, manualBudget) {
    const norm = normalizeText(query);
    const extracted = extractBudgetFromQuery(query);
    const budget = manualBudget > 0 ? manualBudget : extracted.budget;
    const category = detectCategory(norm);
    const transaction = detectTransaction(norm);
    const tokens = tokenizeQuery(query, extracted.matchedText);
    const productQuery = stripBudgetText(query, extracted.matchedText) || (query || '').trim();

    return {
      rawQuery: query || '',
      productQuery,
      normQuery: norm,
      budget: budget || 0,
      budgetFromQuery: Boolean(!manualBudget && extracted.budget),
      category,
      transaction,
      tokens
    };
  }

  function formatBRL(v) {
    return Number(v || 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0
    });
  }

  // Decorador opcional de links de afiliado (nunca exclui lojas sem afiliado)
  function decorateAffiliateUrl(url) {
    const cfg = window.NYXAL_AFFILIATES || {};
    try {
      const u = new URL(url);
      if (u.hostname.includes('amazon.com.br') && cfg.amazonTag) {
        u.searchParams.set('tag', cfg.amazonTag);
        return { url: u.toString(), isAffiliate: true };
      }
      if (u.hostname.includes('magazineluiza.com.br') && cfg.magaluPartner) {
        return { url: u.toString(), isAffiliate: true };
      }
    } catch {
      return { url, isAffiliate: false };
    }
    return { url, isAffiliate: false };
  }

  function buildPlatformLinks(query, category, budget, transaction) {
    const intent = parseIntent(query, budget);
    const q = intent.productQuery || (category && category !== 'todos' ? category : 'ofertas');
    const enc = encodeURIComponent(q);
    const slug = normalizeText(q).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ofertas';
    const normQ = normalizeText(q);
    const isFootwear = /\b(tenis|sapato|chuteira|bota|sandalia|chinelo|corrida|nike|adidas|asics|mizuno|puma|olympikus|new balance)\b/.test(normQ);

    let links = [];

    if (category === 'imoveis') {
      const txPath = transaction === 'alugar' ? 'aluguel' : 'venda';
      links = [
        { name: 'ZAP Imóveis', sub: 'Anúncios de imóveis', url: `https://www.zapimoveis.com.br/${txPath}/imoveis/?onde=${enc}` },
        { name: 'VivaReal', sub: 'Filtro por faixa de valor', url: `https://www.vivareal.com.br/${txPath}/?q=${enc}` },
        { name: 'QuintoAndar', sub: 'Aluguel e compra online', url: `https://www.quintoandar.com.br/${transaction === 'alugar' ? 'alugar' : 'comprar'}/imovel` },
        { name: 'OLX Imóveis', sub: 'Proprietários e imobiliárias', url: `https://www.olx.com.br/imoveis?q=${enc}` }
      ];
    } else if (category === 'viagens' || category === 'hoteis') {
      links = [
        { name: 'Booking.com', sub: 'Hotéis ordenados por tarifa', url: `https://www.booking.com/searchresults.pt-br.html?ss=${enc}&order=price` },
        { name: 'Google Voos', sub: 'Comparador de tarifas aéreas', url: `https://www.google.com/travel/flights?q=${enc}` },
        { name: 'Decolar', sub: 'Pacotes e hospedagens', url: `https://www.decolar.com/search?q=${enc}` },
        { name: 'Airbnb', sub: 'Hospedagens diretas', url: `https://www.airbnb.com.br/s/${enc}/homes` }
      ];
    } else {
      const mlPrice = budget > 0 ? `_PriceRange_0-${budget}_OrderId_PRICE` : '_OrderId_PRICE';
      const amzPrice = budget > 0 ? `&high-price=${budget}&s=price-asc-rank` : '&s=price-asc-rank';
      links = [
        { name: 'Mercado Livre', sub: budget > 0 ? `Menor preço até ${formatBRL(budget)}` : 'Ordenado pelo menor preço', url: `https://lista.mercadolivre.com.br/${slug}${mlPrice}` },
        { name: 'Amazon Brasil', sub: budget > 0 ? `Filtrado até ${formatBRL(budget)}` : 'Menor preço + Prime', url: `https://www.amazon.com.br/s?k=${enc}${amzPrice}` },
        { name: 'Buscapé / Zoom', sub: 'Comparador de várias lojas', url: `https://www.buscape.com.br/search?q=${enc}` },
        { name: 'Magalu', sub: 'Varejo nacional e Pix', url: `https://www.magazineluiza.com.br/busca/${enc}/` }
      ];
      if (isFootwear || category === 'esporte') {
        links.unshift(
          { name: 'Netshoes', sub: 'Especializada em tênis e esporte', url: `https://www.netshoes.com.br/busca?nsCat=Natural&q=${enc}` },
          { name: 'Centauro', sub: 'Lojas oficiais e marcas', url: `https://www.centauro.com.br/busca?q=${enc}` }
        );
      } else {
        links.push({ name: 'Kabum', sub: 'Eletrônicos e hardware', url: `https://www.kabum.com.br/busca/${slug}` });
      }
    }

    return links.map((l) => {
      const dec = decorateAffiliateUrl(l.url);
      return { ...l, url: dec.url, isAffiliate: dec.isAffiliate };
    });
  }

  function scoreItem(item, intent) {
    const haystack = normalizeText(
      [item.title, item.brand, item.category, item.store, ...(item.specs || []), ...(item.tags || [])].join(' ')
    );

    let score = 0;
    const matchedTokens = [];

    if (intent.tokens.length === 0) {
      score = 45 + (item.rating || 4.5) * 8;
    } else {
      for (const tk of intent.tokens) {
        if (normalizeText(item.title).includes(tk)) {
          score += 28;
          matchedTokens.push(tk);
        } else if ((item.tags || []).some((t) => normalizeText(t).includes(tk))) {
          score += 22;
          matchedTokens.push(tk);
        } else if (haystack.includes(tk)) {
          score += 14;
          matchedTokens.push(tk);
        }
      }
      if (intent.category && item.category === intent.category) {
        score += 18;
      }
    }

    if (intent.transaction && item.category === 'imoveis') {
      if (item.transaction === intent.transaction) score += 25;
      else score -= 40;
    }

    const discountPct = item.oldPrice && item.oldPrice > item.price
      ? Math.round(((item.oldPrice - item.price) / item.oldPrice) * 100)
      : 0;

    if (intent.budget > 0) {
      if (item.price <= intent.budget) {
        const proximity = 1 - Math.abs(intent.budget - item.price) / Math.max(intent.budget, 1);
        score += 16 + Math.round(proximity * 10);
      } else if (item.price <= intent.budget * 1.25) {
        score += 4;
      } else {
        score -= 25;
      }
    }

    score += Math.round(((item.rating || 4.5) - 4) * 10) + Math.min(discountPct, 25) * 0.4;

    let aiReason = '';
    if (intent.budget > 0 && item.price <= intent.budget) {
      const save = intent.budget - item.price;
      aiReason = save > 0 ? `Dentro do teto (folga de ${formatBRL(save)})` : 'Encaixe exato no teto';
    } else if (discountPct >= 15) {
      aiReason = `${discountPct}% abaixo do preço de referência`;
    } else if (matchedTokens.length > 0) {
      aiReason = `Correspondência direta: ${matchedTokens.slice(0, 2).join(', ')}`;
    } else {
      aiReason = `Referência em ${item.store}`;
    }

    return {
      ...item,
      discountPct,
      aiScore: Math.round(score),
      matchedTokens,
      aiReason
    };
  }

  function runSearch({ query, category, budget, transaction, onlyInBudget, sortBy, favoritesOnly, favorites }) {
    const intent = parseIntent(query, budget);
    const activeCategory = category && category !== 'todos'
      ? category
      : (intent.category || 'todos');
    const activeTx = transaction && transaction !== 'todos'
      ? transaction
      : (intent.transaction || 'todos');

    let pool = (window.NYXAL_CATALOG || []).slice();

    if (favoritesOnly) {
      const favSet = new Set(favorites || []);
      pool = pool.filter((item) => favSet.has(item.id));
    }

    if (activeCategory !== 'todos') {
      pool = pool.filter((item) => item.category === activeCategory);
    }

    if (activeCategory === 'imoveis' && activeTx !== 'todos') {
      pool = pool.filter((item) => item.transaction === activeTx);
    }

    let scored = pool.map((item) => scoreItem(item, intent));

    if (intent.tokens.length > 0) {
      const strict = scored.filter((it) => it.matchedTokens.length > 0);
      scored = strict.length > 0 ? strict : [];
    }

    const activeBudget = intent.budget;
    let items = scored;
    let nearBudget = [];

    if (activeBudget > 0 && onlyInBudget) {
      items = scored.filter((it) => it.price <= activeBudget);
      nearBudget = scored
        .filter((it) => it.price > activeBudget && it.price <= activeBudget * 1.25)
        .sort((a, b) => a.price - b.price)
        .slice(0, 4);
    }

    const sorters = {
      ia: (a, b) => b.aiScore - a.aiScore,
      menor: (a, b) => a.price - b.price,
      maior: (a, b) => b.price - a.price,
      avaliacao: (a, b) => b.rating - a.rating,
      economia: (a, b) => b.discountPct - a.discountPct
    };
    items.sort(sorters[sortBy] || sorters.ia);

    const platforms = buildPlatformLinks(query, activeCategory, activeBudget, activeTx);

    return {
      intent,
      activeCategory,
      activeTx,
      activeBudget,
      items,
      nearBudget,
      platforms
    };
  }

  // Varredura Web ao Vivo: 1º tenta backend /api/search (Netlify/Vercel), 2º Gemini Google Search Grounding
  async function liveWebScan({ query, budget, category, geminiKey }) {
    const cleanQ = (query || '').trim();
    if (!cleanQ) return null;

    // 1. Tenta endpoint serverless (/api/search) se o site estiver hospedado com backend (ex: Netlify Functions)
    try {
      const params = new URLSearchParams({
        q: cleanQ,
        budget: String(budget || 0),
        category: category || 'todos'
      });
      const res = await fetch(`/api/search?${params.toString()}`, { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.items) && data.items.length > 0) {
          return { source: data.source || 'web', summary: data.summary || '', items: data.items };
        }
      }
    } catch {
      // Sem backend /api/search ativo — tenta Gemini Grounding direto se houver chave
    }

    // 2. Gemini API oficial com Google Search Grounding (varredura real na internet)
    if (!geminiKey) return null;

    const budgetText = budget > 0 ? `com orçamento máximo de ${formatBRL(budget)}` : 'com foco no melhor custo-benefício';
    const prompt = `Faça uma varredura na internet brasileira por "${cleanQ}" ${budgetText}.
Responda em português com um resumo curto (2 frases) dizendo em quais sites confiáveis encontramos as melhores ofertas e preços aproximados. Não invente links; use apenas fontes reais da busca.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { maxOutputTokens: 240, temperature: 0.2 }
        })
      }
    );

    if (!res.ok) return null;
    const payload = await res.json();
    const cand = payload?.candidates?.[0];
    const summary = cand?.content?.parts?.map((p) => p.text || '').join(' ').trim() || '';
    const chunks = cand?.groundingMetadata?.groundingChunks || [];

    const liveItems = chunks
      .filter((c) => c.web && c.web.uri && /^https:\/\//i.test(c.web.uri))
      .slice(0, 6)
      .map((c, idx) => {
        let host = 'Site externo';
        try {
          host = new URL(c.web.uri).hostname.replace(/^www\./, '');
        } catch {}
        const dec = decorateAffiliateUrl(c.web.uri);
        return {
          id: `live-${idx}-${Date.now()}`,
          title: c.web.title || `${cleanQ} — oferta em ${host}`,
          category: category && category !== 'todos' ? category : 'eletronicos',
          brand: host,
          price: 0,
          oldPrice: 0,
          rating: 0,
          reviews: 0,
          store: host,
          url: dec.url,
          image: '',
          specs: ['Encontrado na varredura web ao vivo', 'Confira valor e frete no site oficial'],
          aiReason: `Encontrado em ${host} na varredura ao vivo`,
          isLiveWeb: true
        };
      });

    if (!summary && liveItems.length === 0) return null;
    return { source: 'gemini-search', summary, items: liveItems };
  }

  function respondChat(message, context) {
    const norm = normalizeText(message);
    const items = context.items || [];

    if (/limpar|reset|zerar/.test(norm)) {
      return { action: 'reset', reply: 'Filtros limpos! Exibindo novamente o catálogo inicial.' };
    }
    if (/aumenta|esticar|\+20|\+25|subir/.test(norm)) {
      const pct = norm.includes('25') ? 1.25 : 1.2;
      return {
        action: 'stretchBudget',
        factor: pct,
        reply: `Aumentei seu teto em ${Math.round((pct - 1) * 100)}% e atualizei os resultados.`
      };
    }
    if (/mais barato|menor preco|economizar/.test(norm)) {
      const priced = items.filter((i) => i.price > 0).sort((a, b) => a.price - b.price);
      const cheapest = priced[0];
      return {
        action: 'sort',
        sortBy: 'menor',
        reply: cheapest
          ? `Ordenei pelo menor preço. O mais econômico listado é ${cheapest.title} por ${formatBRL(cheapest.price)} (${cheapest.store}).`
          : 'Ordenei pelo menor preço. Confira também os links diretos abaixo já ordenados por menor valor.'
      };
    }
    if (/compar/.test(norm)) {
      if (items.length < 2) {
        return { reply: 'Preciso de pelo menos 2 resultados visíveis para comparar lado a lado.' };
      }
      const [a, b] = items;
      return {
        action: 'openCompareTop2',
        reply: `Comparei as 2 principais opções:\n• ${a.title} (${a.store})\n• ${b.title} (${b.store})\nAbri a tabela comparativa para você.`
      };
    }
    if (/recomend|melhor|indica|escolh/.test(norm)) {
      const top = items[0];
      if (!top) {
        return { reply: 'Nenhum item local coube nesse teto. Use os links diretos das lojas abaixo já filtrados pelo seu orçamento.' };
      }
      return {
        reply: `Principal opção atual: ${top.title} (${top.price > 0 ? formatBRL(top.price) : 'conferir no site'}) em ${top.store}.`
      };
    }

    return {
      action: 'search',
      query: message,
      reply: `Iniciei a varredura para "${message}". Confira os sites encontrados e o aviso de segurança antes de comprar.`
    };
  }

  window.NyxalAI = {
    parseIntent,
    parseNumberBR,
    formatBRL,
    runSearch,
    liveWebScan,
    respondChat
  };
})();
