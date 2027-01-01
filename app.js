// ============================================================================
// Real Nyxal Buscas — Aplicação Frontend (Gato Cinza + Varredura + Termos)
// ============================================================================

(function () {
  const $ = (id) => document.getElementById(id);

  // Ícone SVG minimalista de gato cinza (sem brilho neon) usado como fallback de imagem
  const FALLBACK_IMG =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="375" viewBox="0 0 600 375">
        <rect width="600" height="375" fill="#181b22"/>
        <g transform="translate(240, 105)" fill="none" stroke="#9ca3af" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
          <path d="M18 46 L12 10 L46 28 Q60 24 74 28 L108 10 L102 46 Q116 64 112 88 Q106 118 60 120 Q14 118 8 88 Q4 64 18 46 Z" fill="#272c37"/>
          <circle cx="42" cy="68" r="4.5" fill="#d1d5db" stroke="none"/>
          <circle cx="78" cy="68" r="4.5" fill="#d1d5db" stroke="none"/>
          <path d="M55 82 L65 82 L60 88 Z" fill="#9ca3af" stroke="none"/>
          <path d="M48 94 Q60 102 72 94" stroke-width="3.5"/>
          <line x1="12" y1="78" x2="32" y2="80" stroke-width="3"/>
          <line x1="12" y1="88" x2="32" y2="88" stroke-width="3"/>
          <line x1="108" y1="78" x2="88" y2="80" stroke-width="3"/>
          <line x1="108" y1="88" x2="88" y2="88" stroke-width="3"/>
        </g>
        <text x="300" y="272" text-anchor="middle" fill="#9ca3af" font-family="sans-serif" font-size="16" font-weight="600">Real Nyxal Buscas</text>
      </svg>`
    );

  const state = {
    query: '',
    budget: 0,
    category: 'todos',
    transaction: 'todos',
    onlyInBudget: true,
    sortBy: 'ia',
    favoritesOnly: false,
    favorites: JSON.parse(localStorage.getItem('nyxal_favorites') || '[]'),
    compareIds: [],
    history: JSON.parse(localStorage.getItem('nyxal_history') || '[]'),
    theme: localStorage.getItem('nyxal_theme') || 'dark',
    geminiKey: localStorage.getItem('nyxal_gemini_key') || '',
    autoRedirect: localStorage.getItem('nyxal_auto_redirect') === '1',
    redirectWarning: localStorage.getItem('nyxal_redirect_warn') !== '0',
    cookieConsent: localStorage.getItem('nyxal_cookie_consent') || '',
    lastResult: null,
    liveItems: []
  };

  let toastTimer = null;

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2800);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isSafeHttpsUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function openExternalOffer(url, label = 'Plataforma externa') {
    if (!isSafeHttpsUrl(url)) {
      showToast('Link bloqueado: apenas URLs HTTPS oficiais são permitidas.');
      return;
    }
    if (state.redirectWarning) {
      $('redirectDestLabel').textContent = label;
      $('redirectConfirmLink').href = url;
      $('redirectModal').classList.add('open');
      return;
    }
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      $('redirectDestLabel').textContent = `${label} (clique abaixo para abrir)`;
      $('redirectConfirmLink').href = url;
      $('redirectModal').classList.add('open');
    }
  }

  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('nyxal_theme', state.theme);
    if ($('themeIconSun')) $('themeIconSun').style.display = state.theme === 'dark' ? '' : 'none';
    if ($('themeIconMoon')) $('themeIconMoon').style.display = state.theme === 'light' ? '' : 'none';
  }

  function syncAiStatusUI() {
    const hasKey = Boolean(state.geminiKey);
    $('aiStatusDot')?.classList.toggle('gemini', hasKey);
    if ($('aiStatusLabel')) $('aiStatusLabel').textContent = hasKey ? 'Varredura Web' : 'IA Local';
    if ($('chatModeLabel')) {
      $('chatModeLabel').textContent = hasKey
        ? 'Online • Varredura Web (Gemini Search)'
        : 'Online • Busca por orçamento';
    }
    if ($('geminiKeyInput')) $('geminiKeyInput').value = state.geminiKey;
  }

  function updateBudgetControls(budgetValue) {
    const val = Math.max(0, Number(budgetValue) || 0);
    state.budget = val;

    const slider = $('budgetSlider');
    if (slider) {
      const maxForCat = state.category === 'imoveis' && state.transaction !== 'alugar' ? 1000000 : 10000;
      const stepForCat = maxForCat > 10000 ? 10000 : 100;
      slider.max = String(Math.max(maxForCat, val));
      slider.step = String(stepForCat);
      slider.value = String(val);
    }

    if ($('sliderLabel')) {
      $('sliderLabel').textContent = val > 0 ? window.NyxalAI.formatBRL(val) : 'Sem limite';
    }
    if ($('budgetInput') && document.activeElement !== $('budgetInput')) {
      $('budgetInput').value = val > 0 ? val.toLocaleString('pt-BR') : '';
    }
  }

  function renderPrompts() {
    const row = $('promptsRow');
    if (!row) return;
    row.innerHTML = (window.NYXAL_PROMPTS || [])
      .map(
        (p) =>
          `<button type="button" class="prompt-chip" data-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`
      )
      .join('');
  }

  function renderHistory() {
    const row = $('historyRow');
    if (!row) return;
    if (!state.history.length) {
      row.innerHTML = '';
      return;
    }
    row.innerHTML = state.history
      .slice(0, 5)
      .map(
        (q) =>
          `<button type="button" class="history-chip" data-history="${escapeHtml(q)}">↺ ${escapeHtml(q)}</button>`
      )
      .join('');
  }

  function pushHistory(q) {
    const clean = (q || '').trim();
    if (!clean) return;
    state.history = [clean, ...state.history.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    localStorage.setItem('nyxal_history', JSON.stringify(state.history));
    renderHistory();
  }

  function renderCategories() {
    const strip = $('categoryStrip');
    if (!strip) return;
    const catalog = window.NYXAL_CATALOG || [];
    strip.innerHTML = (window.NYXAL_CATEGORIES || [])
      .map((cat) => {
        const count = cat.id === 'todos'
          ? catalog.length
          : catalog.filter((i) => i.category === cat.id).length;
        const active = state.category === cat.id ? ' active' : '';
        return `<button type="button" class="cat-pill${active}" data-cat="${escapeHtml(cat.id)}">
          <span>${cat.icon}</span>
          <span>${escapeHtml(cat.label)}</span>
          <span class="cat-count">${count}</span>
        </button>`;
      })
      .join('');
  }

  function getItemById(id) {
    return (
      state.liveItems.find((x) => x.id === id) ||
      (window.NYXAL_CATALOG || []).find((x) => x.id === id)
    );
  }

  function createCardHTML(item, isNear = false) {
    const isFav = state.favorites.includes(item.id);
    const isCmp = state.compareIds.includes(item.id);
    const fmt = window.NyxalAI.formatBRL;
    const catObj = (window.NYXAL_CATEGORIES || []).find((c) => c.id === item.category);
    const liveBadge = item.isLiveWeb ? '<span class="badge badge-live">Encontrado na web</span>' : '';
    const budgetBadge = isNear
      ? '<span class="badge badge-near">Logo acima do teto</span>'
      : (state.budget > 0 && item.price > 0 && item.price <= state.budget
          ? '<span class="badge badge-ok">No orçamento</span>'
          : '');
    const discountBadge = item.discountPct >= 10
      ? `<span class="badge badge-discount">-${item.discountPct}%</span>`
      : '';

    const priceHtml = item.price > 0
      ? `${item.oldPrice > item.price ? `<div class="card-old-price">${fmt(item.oldPrice)}</div>` : ''}
         <div class="card-price">${fmt(item.price)} <span class="card-price-unit">${escapeHtml(item.priceUnit || '')}</span></div>`
      : `<div class="card-price" style="font-size:1rem">Ver preço atualizado no site</div>`;

    return `<article class="result-card" data-id="${escapeHtml(item.id)}">
      <div class="card-media">
        <img src="${escapeHtml(item.image || FALLBACK_IMG)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMG}'" />
        <div class="card-badges">
          ${liveBadge}
          <span class="badge badge-cat">${escapeHtml(catObj ? catObj.label : item.category)}</span>
          ${budgetBadge}
          ${discountBadge}
        </div>
        <button type="button" class="card-fav-btn${isFav ? ' saved' : ''}" data-action="fav" data-id="${escapeHtml(item.id)}" aria-label="Salvar item" title="Salvar item">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
      </div>
      <div class="card-body">
        <div class="card-meta-row">
          <span class="card-store">${escapeHtml(item.store)}</span>
          ${item.rating ? `<span class="card-rating">★ ${Number(item.rating).toFixed(1)} (${item.reviews || 0})</span>` : '<span class="card-rating">Site externo</span>'}
        </div>
        <h3 class="card-title">${escapeHtml(item.title)}</h3>
        <p class="card-specs">${escapeHtml((item.specs || []).slice(0, 3).join(' • '))}</p>
        <div class="card-ai-note">${escapeHtml(item.aiReason || `Encontrado em ${item.store}`)}</div>
        <div class="card-price-block">${priceHtml}</div>
        <div class="card-actions">
          <button type="button" class="btn-offer" data-action="offer" data-id="${escapeHtml(item.id)}">Ir para o site ↗</button>
          <button type="button" class="btn-details" data-action="detail" data-id="${escapeHtml(item.id)}">Detalhes</button>
          <button type="button" class="btn-details${isCmp ? ' active' : ''}" data-action="compare" data-id="${escapeHtml(item.id)}" title="Comparar">${isCmp ? '✓' : '⇄'}</button>
        </div>
      </div>
    </article>`;
  }

  function renderPlatforms(platforms, queryText) {
    const grid = $('platformLinksGrid');
    if (!grid) return;
    const desc = $('livePlatformsDesc');
    if (desc) {
      desc.textContent = queryText
        ? `Os melhores preços para "${queryText}" podem ser conferidos diretamente nestes sites (já ordenados pelo menor valor quando suportado):`
        : 'Links diretos em HTTPS para conferir disponibilidade e menor preço real nas plataformas:';
    }
    grid.innerHTML = (platforms || [])
      .map(
        (p) => `<button type="button" class="platform-link-card" data-platform-url="${escapeHtml(p.url)}" data-platform-name="${escapeHtml(p.name)}">
          <div>
            <span class="platform-link-name">${escapeHtml(p.name)}</span>
            <span class="platform-link-sub">${escapeHtml(p.sub)}</span>
          </div>
          <span class="platform-link-arrow">↗</span>
        </button>`
      )
      .join('');
  }

  function renderSummary(result, liveSummary = null, liveCount = 0) {
    const box = $('aiSummaryCard');
    if (!box) return;
    const hasSearch = Boolean(state.query.trim() || state.budget > 0 || state.category !== 'todos' || state.favoritesOnly);
    if (!hasSearch) {
      box.classList.remove('visible');
      return;
    }

    const tags = [];
    if (state.query.trim()) tags.push(`Busca: "${state.query.trim()}"`);
    if (result.activeBudget > 0) tags.push(`Teto: ${window.NyxalAI.formatBRL(result.activeBudget)}`);
    if (result.activeCategory !== 'todos') {
      const c = (window.NYXAL_CATEGORIES || []).find((x) => x.id === result.activeCategory);
      tags.push(`Categoria: ${c ? c.label : result.activeCategory}`);
    }
    if (result.activeCategory === 'imoveis' && result.activeTx !== 'todos') {
      tags.push(`Tipo: ${result.activeTx}`);
    }

    const storeList = (result.platforms || []).slice(0, 4).map((p) => p.name).join(', ');
    const defaultDesc = liveCount > 0
      ? `Varredura ao vivo concluída: encontramos ${liveCount} resultados para "${result.intent.productQuery}" na internet.`
      : (result.items.length
          ? `Encontramos ${result.items.length} ${result.items.length === 1 ? 'referência' : 'referências'} para "${result.intent.productQuery || state.query}" e preparamos links diretos de menor preço em ${storeList}.`
          : `Não havia item fixo no catálogo local para "${result.intent.productQuery}", mas montamos links diretos já filtrados pelo seu orçamento em: ${storeList}.`);

    box.innerHTML = `<div class="ai-summary-top">
      <div>
        <div class="ai-summary-title">${liveSummary || liveCount > 0 ? 'Varredura Web Concluída' : 'Resumo da Busca por Orçamento'}</div>
        <p class="ai-summary-desc">${escapeHtml(liveSummary || defaultDesc)}</p>
      </div>
    </div>
    <div class="ai-summary-tags">${tags.map((t) => `<span class="ai-tag">${escapeHtml(t)}</span>`).join('')}</div>`;
    box.classList.add('visible');
  }

  function syncCompareDock() {
    const dock = $('compareDock');
    if (!dock) return;
    const count = state.compareIds.length;
    dock.classList.toggle('visible', count >= 2);
    if ($('compareDockInfo')) {
      $('compareDockInfo').textContent = `${count} ${count === 1 ? 'item selecionado' : 'itens selecionados'}`;
    }
  }

  function syncFavoritesBadge() {
    if ($('favCountBadge')) $('favCountBadge').textContent = String(state.favorites.length);
    $('favoritesToggleBtn')?.classList.toggle('active', state.favoritesOnly);
  }

  function renderAll(options = {}) {
    const result = window.NyxalAI.runSearch({
      query: state.query,
      category: state.category,
      budget: state.budget,
      transaction: state.transaction,
      onlyInBudget: state.onlyInBudget,
      sortBy: state.sortBy,
      favoritesOnly: state.favoritesOnly,
      favorites: state.favorites
    });

    state.lastResult = result;

    if (result.intent.budgetFromQuery && result.activeBudget > 0 && state.budget !== result.activeBudget) {
      updateBudgetControls(result.activeBudget);
    }

    if (options.syncCategory && result.activeCategory !== state.category) {
      state.category = result.activeCategory;
      renderCategories();
    }

    if ($('transactionPills')) {
      $('transactionPills').style.display = state.category === 'imoveis' ? 'inline-flex' : 'none';
    }

    const combinedItems = state.liveItems.length > 0 && !state.favoritesOnly
      ? [...state.liveItems, ...result.items]
      : result.items;

    const heading = $('resultsHeading');
    if (heading) {
      if (state.favoritesOnly) heading.textContent = 'Seus itens salvos';
      else if (state.query.trim()) heading.textContent = `Encontramos "${result.intent.productQuery || state.query.trim()}" nestes sites`;
      else heading.textContent = 'Destaques do Real Nyxal';
    }

    if ($('resultsCount')) {
      $('resultsCount').textContent = `${combinedItems.length} ${combinedItems.length === 1 ? 'opção listada' : 'opções listadas'}`;
    }

    const grid = $('resultsGrid');
    const empty = $('emptyState');
    if (combinedItems.length > 0) {
      grid.innerHTML = combinedItems.map((it) => createCardHTML(it, false)).join('');
      if (empty) empty.style.display = 'none';
    } else {
      grid.innerHTML = '';
      if (empty) empty.style.display = 'block';
    }

    const nearWrap = $('nearBudgetWrap');
    const nearGrid = $('nearBudgetGrid');
    if (nearWrap && nearGrid) {
      if (result.nearBudget.length > 0) {
        nearGrid.innerHTML = result.nearBudget.map((it) => createCardHTML(it, true)).join('');
        nearWrap.style.display = 'block';
      } else {
        nearGrid.innerHTML = '';
        nearWrap.style.display = 'none';
      }
    }

    renderPlatforms(result.platforms, result.intent.productQuery);
    renderSummary(result, options.liveSummary || null, state.liveItems.length);
    syncCompareDock();
    syncFavoritesBadge();

    return result;
  }

  function executeSearch(queryText, { fromSubmit = false } = {}) {
    state.query = (queryText ?? $('searchInput').value).trim();
    state.liveItems = [];
    if ($('searchInput')) $('searchInput').value = state.query;

    const rawBudget = $('budgetInput')?.value.trim();
    const parsedManual = rawBudget ? window.NyxalAI.parseNumberBR(rawBudget) : 0;
    if (parsedManual > 0) {
      updateBudgetControls(parsedManual);
    } else if (!rawBudget) {
      const intent = window.NyxalAI.parseIntent(state.query, 0);
      updateBudgetControls(intent.budget || 0);
    }

    if (state.query) pushHistory(state.query);
    state.favoritesOnly = false;

    const result = renderAll({ syncCategory: true });

    if (fromSubmit && state.autoRedirect && result.platforms && result.platforms[0]) {
      const target = result.platforms[0];
      openExternalOffer(target.url, `${target.name} — melhor preço`);
    }

    // Dispara varredura web ao vivo (via /api/search se hospedado com backend, ou Gemini Search Grounding)
    if (fromSubmit && state.query) {
      const thinking = $('aiThinking');
      if (thinking) thinking.classList.add('visible');
      if ($('aiThinkingSub')) $('aiThinkingSub').textContent = `Varrendo sites para "${result.intent.productQuery}"...`;

      window.NyxalAI.liveWebScan({
        query: state.query,
        budget: result.activeBudget,
        category: result.activeCategory,
        geminiKey: state.geminiKey
      })
        .then((live) => {
          if (live && (live.items?.length || live.summary)) {
            state.liveItems = live.items || [];
            renderAll({ liveSummary: live.summary });
          }
        })
        .catch(() => {})
        .finally(() => {
          if (thinking) thinking.classList.remove('visible');
        });
    }
  }

  function openDetailModal(itemId) {
    const item = getItemById(itemId);
    if (!item) return;
    const fmt = window.NyxalAI.formatBRL;
    $('detailModalContent').innerHTML = `
      <img class="detail-hero-img" src="${escapeHtml(item.image || FALLBACK_IMG)}" alt="${escapeHtml(item.title)}" onerror="this.onerror=null;this.src='${FALLBACK_IMG}'" />
      <div class="detail-body">
        <div class="card-meta-row" style="margin-bottom:6px">
          <span class="card-store">${escapeHtml(item.store)} • ${escapeHtml(item.brand || '')}</span>
          ${item.rating ? `<span class="card-rating">★ ${Number(item.rating).toFixed(1)} (${item.reviews} avaliações)</span>` : ''}
        </div>
        <h2 style="font-family:var(--font-display);font-size:1.25rem;margin-bottom:10px">${escapeHtml(item.title)}</h2>
        <div class="card-price" style="font-size:1.5rem">${item.price > 0 ? fmt(item.price) : 'Conferir valor no site'} <span class="card-price-unit">${escapeHtml(item.priceUnit || '')}</span></div>
        <div class="detail-spec-list">
          ${(item.specs || []).map((s) => `<span class="detail-spec-pill">${escapeHtml(s)}</span>`).join('')}
        </div>
        <div class="legal-box" style="margin-bottom:14px">
          <strong>Aviso:</strong> o Real Nyxal Buscas apenas redireciona para o site externo e não se responsabiliza por oferta, valor, entrega ou eventuais golpes.
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="search-submit-btn" id="detailOfferBtn" style="flex:1">Ir para o site oficial ↗</button>
          <button type="button" class="btn-details" data-close="detailModal">Fechar</button>
        </div>
      </div>`;
    $('detailOfferBtn')?.addEventListener('click', () => {
      $('detailModal').classList.remove('open');
      openExternalOffer(item.url, `${item.store} — ${item.title}`);
    });
    $('detailModal').classList.add('open');
  }

  function openCompareModal() {
    const items = state.compareIds.map((id) => getItemById(id)).filter(Boolean);
    if (items.length < 2) {
      showToast('Selecione pelo menos 2 itens para comparar.');
      return;
    }
    const fmt = window.NyxalAI.formatBRL;
    $('compareModalContent').innerHTML = `
      <h2 style="font-family:var(--font-display);font-size:1.28rem;margin-bottom:6px">Comparador Real Nyxal</h2>
      <p style="font-size:0.84rem;color:var(--text-secondary)">Comparação lado a lado de preço de referência, site e especificações.</p>
      <div style="overflow-x:auto">
        <table class="compare-table">
          <thead>
            <tr>
              <th>Critério</th>
              ${items.map((i) => `<th>${escapeHtml(i.title)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Preço</th>
              ${items.map((i) => `<td><strong>${i.price > 0 ? fmt(i.price) : 'Ver no site'}</strong> ${escapeHtml(i.priceUnit || '')}</td>`).join('')}
            </tr>
            <tr>
              <th>Site</th>
              ${items.map((i) => `<td>${escapeHtml(i.store)}</td>`).join('')}
            </tr>
            <tr>
              <th>Destaques</th>
              ${items.map((i) => `<td>${escapeHtml((i.specs || []).join(' • '))}</td>`).join('')}
            </tr>
            <tr>
              <th>Ação</th>
              ${items.map((i) => `<td><button type="button" class="btn-offer" data-cmp-offer="${escapeHtml(i.id)}">Ir para o site ↗</button></td>`).join('')}
            </tr>
          </tbody>
        </table>
      </div>`;

    $('compareModalContent').querySelectorAll('[data-cmp-offer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = items.find((x) => x.id === btn.dataset.cmpOffer);
        if (it) {
          $('compareModal').classList.remove('open');
          openExternalOffer(it.url, `${it.store} — ${it.title}`);
        }
      });
    });

    $('compareModal').classList.add('open');
  }

  function appendChatMessage(role, text) {
    const box = $('chatMessages');
    if (!box) return;
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function handleChatSend(msg) {
    const clean = (msg || '').trim();
    if (!clean) return;
    appendChatMessage('user', clean);
    const res = window.NyxalAI.respondChat(clean, {
      items: [...state.liveItems, ...(state.lastResult?.items || [])],
      budget: state.budget
    });

    if (res.action === 'reset') {
      resetAllFilters();
    } else if (res.action === 'stretchBudget') {
      const base = state.budget > 0 ? state.budget : 2000;
      updateBudgetControls(Math.round(base * (res.factor || 1.2)));
      renderAll();
    } else if (res.action === 'sort') {
      state.sortBy = res.sortBy;
      if ($('sortSelect')) $('sortSelect').value = res.sortBy;
      renderAll();
    } else if (res.action === 'openCompareTop2') {
      const top2 = [...state.liveItems, ...(state.lastResult?.items || [])].slice(0, 2).map((i) => i.id);
      if (top2.length === 2) {
        state.compareIds = top2;
        syncCompareDock();
        openCompareModal();
      }
    } else if (res.action === 'search') {
      executeSearch(res.query, { fromSubmit: true });
    }

    appendChatMessage('ai', res.reply);
  }

  function resetAllFilters() {
    state.query = '';
    state.liveItems = [];
    state.category = 'todos';
    state.transaction = 'todos';
    state.onlyInBudget = true;
    state.sortBy = 'ia';
    state.favoritesOnly = false;
    if ($('searchInput')) $('searchInput').value = '';
    if ($('budgetInput')) $('budgetInput').value = '';
    if ($('sortSelect')) $('sortSelect').value = 'ia';
    $('onlyInBudgetBtn')?.classList.add('active');
    document.querySelectorAll('.tx-pill').forEach((b) => b.classList.toggle('active', b.dataset.tx === 'todos'));
    updateBudgetControls(0);
    renderCategories();
    renderAll();
  }

  function initCookiesUI() {
    const banner = $('cookieBanner');
    if (banner && !state.cookieConsent) banner.classList.add('visible');

    const closeCookies = (mode) => {
      state.cookieConsent = mode;
      localStorage.setItem('nyxal_cookie_consent', mode);
      banner?.classList.remove('visible');
      showToast('Preferência de cookies salva no navegador');
    };

    $('cookieAcceptBtn')?.addEventListener('click', () => closeCookies('accepted'));
    $('cookieEssentialBtn')?.addEventListener('click', () => closeCookies('essential'));
    $('cookieOpenBtn')?.addEventListener('click', () => banner?.classList.add('visible'));

    $('redirectConfirmLink')?.addEventListener('click', () => {
      $('redirectModal').classList.remove('open');
    });

    const syncModeButtons = () => {
      $('autoRedirectBtn')?.classList.toggle('active', state.autoRedirect);
      if ($('autoRedirectLabel')) $('autoRedirectLabel').textContent = state.autoRedirect ? 'Ligado' : 'Desligado';
      $('redirectWarnToggleBtn')?.classList.toggle('active', state.redirectWarning);
      if ($('redirectWarnLabel')) $('redirectWarnLabel').textContent = state.redirectWarning ? 'Ativo' : 'Desligado';
    };
    syncModeButtons();

    $('autoRedirectBtn')?.addEventListener('click', () => {
      state.autoRedirect = !state.autoRedirect;
      localStorage.setItem('nyxal_auto_redirect', state.autoRedirect ? '1' : '0');
      syncModeButtons();
      showToast(state.autoRedirect ? 'Redirecionamento automático ligado' : 'Redirecionamento automático desligado');
    });

    $('redirectWarnToggleBtn')?.addEventListener('click', () => {
      state.redirectWarning = !state.redirectWarning;
      localStorage.setItem('nyxal_redirect_warn', state.redirectWarning ? '1' : '0');
      syncModeButtons();
      showToast(state.redirectWarning ? 'Aviso de redirecionamento ativado' : 'Aviso de redirecionamento desativado');
    });
  }

  function initVoiceSearch() {
    const btn = $('voiceBtn');
    if (!btn) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      btn.addEventListener('click', () => showToast('Busca por voz indisponível neste navegador.'));
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'pt-BR';
    rec.interimResults = false;

    rec.onstart = () => btn.classList.add('listening');
    rec.onend = () => btn.classList.remove('listening');
    rec.onerror = () => {
      btn.classList.remove('listening');
      showToast('Não foi possível capturar áudio.');
    };
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        executeSearch(transcript, { fromSubmit: true });
        showToast(`Você disse: "${transcript}"`);
      }
    };

    btn.addEventListener('click', () => {
      try {
        rec.start();
      } catch {
        rec.stop();
      }
    });
  }

  function openTermsModal() {
    $('termsModal')?.classList.add('open');
  }

  function bindEvents() {
    $('searchForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      executeSearch($('searchInput').value, { fromSubmit: true });
    });

    $('budgetInput')?.addEventListener('change', () => {
      const val = window.NyxalAI.parseNumberBR($('budgetInput').value) || 0;
      updateBudgetControls(val);
      renderAll();
    });

    $('budgetSlider')?.addEventListener('input', (e) => {
      const val = Number(e.target.value) || 0;
      updateBudgetControls(val);
      renderAll();
    });

    $('onlyInBudgetBtn')?.addEventListener('click', (e) => {
      state.onlyInBudget = !state.onlyInBudget;
      e.currentTarget.classList.toggle('active', state.onlyInBudget);
      renderAll();
    });

    $('sortSelect')?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderAll();
    });

    $('categoryStrip')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      state.category = btn.dataset.cat;
      state.favoritesOnly = false;
      renderCategories();
      updateBudgetControls(state.budget);
      renderAll();
    });

    $('transactionPills')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tx]');
      if (!btn) return;
      state.transaction = btn.dataset.tx;
      document.querySelectorAll('.tx-pill').forEach((p) => p.classList.toggle('active', p === btn));
      updateBudgetControls(state.budget);
      renderAll();
    });

    $('promptsRow')?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-prompt]');
      if (!chip) return;
      executeSearch(chip.dataset.prompt, { fromSubmit: true });
    });

    $('historyRow')?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-history]');
      if (!chip) return;
      executeSearch(chip.dataset.history, { fromSubmit: true });
    });

    const handleCardClick = (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      const item = getItemById(id);
      if (!item) return;

      if (action === 'offer') {
        openExternalOffer(item.url, `${item.store} — ${item.title}`);
      } else if (action === 'detail') {
        openDetailModal(id);
      } else if (action === 'fav') {
        if (state.favorites.includes(id)) {
          state.favorites = state.favorites.filter((x) => x !== id);
          showToast('Removido dos salvos');
        } else {
          state.favorites.push(id);
          showToast('Salvo na sua lista');
        }
        localStorage.setItem('nyxal_favorites', JSON.stringify(state.favorites));
        renderAll();
      } else if (action === 'compare') {
        if (state.compareIds.includes(id)) {
          state.compareIds = state.compareIds.filter((x) => x !== id);
        } else {
          if (state.compareIds.length >= 3) {
            showToast('Você pode comparar até 3 itens por vez.');
            return;
          }
          state.compareIds.push(id);
        }
        renderAll();
      }
    };

    $('resultsGrid')?.addEventListener('click', handleCardClick);
    $('nearBudgetGrid')?.addEventListener('click', handleCardClick);

    $('platformLinksGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-platform-url]');
      if (!btn) return;
      openExternalOffer(btn.dataset.platformUrl, `${btn.dataset.platformName} — busca direta`);
    });

    $('emptyStretchBtn')?.addEventListener('click', () => {
      const base = state.budget > 0 ? state.budget : 2000;
      updateBudgetControls(Math.round(base * 1.25));
      renderAll();
      showToast('Orçamento ampliado em +25%');
    });

    $('emptyResetBtn')?.addEventListener('click', resetAllFilters);
    $('brandResetBtn')?.addEventListener('click', () => {
      resetAllFilters();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    $('favoritesToggleBtn')?.addEventListener('click', () => {
      state.favoritesOnly = !state.favoritesOnly;
      renderAll();
    });

    $('themeToggleBtn')?.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    // Termos de Uso
    $('termsOpenBtn')?.addEventListener('click', openTermsModal);
    $('disclaimerTermsBtn')?.addEventListener('click', openTermsModal);
    $('footerTermsBtn')?.addEventListener('click', openTermsModal);
    $('redirectTermsBtn')?.addEventListener('click', () => {
      $('redirectModal')?.classList.remove('open');
      openTermsModal();
    });

    $('openCompareBtn')?.addEventListener('click', openCompareModal);
    $('clearCompareBtn')?.addEventListener('click', () => {
      state.compareIds = [];
      renderAll();
    });

    $('aiSettingsBtn')?.addEventListener('click', () => $('aiSettingsModal').classList.add('open'));
    $('saveGeminiKeyBtn')?.addEventListener('click', () => {
      const val = $('geminiKeyInput').value.trim();
      state.geminiKey = val;
      if (val) localStorage.setItem('nyxal_gemini_key', val);
      else localStorage.removeItem('nyxal_gemini_key');
      syncAiStatusUI();
      $('aiSettingsModal').classList.remove('open');
      showToast(val ? 'Varredura Web via Gemini ativada' : 'Usando modo local');
    });
    $('clearGeminiKeyBtn')?.addEventListener('click', () => {
      state.geminiKey = '';
      localStorage.removeItem('nyxal_gemini_key');
      syncAiStatusUI();
      $('aiSettingsModal').classList.remove('open');
      showToast('Modo local ativado');
    });

    const toggleChat = (open) => $('chatDrawer')?.classList.toggle('open', open);
    $('chatFab')?.addEventListener('click', () => toggleChat(!$('chatDrawer').classList.contains('open')));
    $('heroMascotBtn')?.addEventListener('click', () => toggleChat(true));
    $('chatCloseBtn')?.addEventListener('click', () => toggleChat(false));

    $('chatForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('chatInput');
      if (!input.value.trim()) return;
      handleChatSend(input.value);
      input.value = '';
    });

    document.querySelectorAll('.chat-sug-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleChatSend(btn.dataset.chat));
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => $(btn.dataset.close)?.classList.remove('open'));
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('open');
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
        toggleChat(false);
      }
    });
  }

  function init() {
    applyTheme(state.theme);
    syncAiStatusUI();
    renderPrompts();
    renderHistory();
    renderCategories();
    updateBudgetControls(0);
    initCookiesUI();
    initVoiceSearch();
    bindEvents();
    renderAll();

    appendChatMessage(
      'ai',
      'Olá! Digite o produto, marca e orçamento (ex.: "tênis Nike até R$ 600") que eu encontro os sites com melhor preço para você.'
    );
  }

  document.addEventListener('DOMContentLoaded', init);
})();
