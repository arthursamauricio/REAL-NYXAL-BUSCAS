// ============================================================================
// Cloudflare Worker Entrypoint — Real Nyxal Buscas
// Serve /api/search dinamicamente e delega arquivos estáticos para env.ASSETS
// ============================================================================

import { onRequestGet as handleSearch } from './functions/api/search.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/search' && request.method === 'GET') {
      return handleSearch({ request, env, ctx });
    }

    return env.ASSETS.fetch(request);
  }
};
