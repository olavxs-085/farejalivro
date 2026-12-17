// FarejaLivro — lê posts públicos de perfis de ofertas no Bluesky e separa as promoções de livro.
// Usado pela extensão (aba Promoções) e pelo painel da equipe. Só texto: não executa nada do post.
globalThis.FarejaPromoParser = (() => {
  // Sinal de livro (nunca só "box" ou "manga": "Box c/24 máscaras", "manga curta" são outra coisa)
  const LIVRO = /(\b(livros?|hqs?|mangás|mangá|quadrinhos?|graphic novel|capa dura|capa comum|brochura|kindle|e-?books?|editora|trilogia|box de livros|box com \d+ livros|edição de (luxo|colecionador)|darkside|intr[ií]nseca|rocco|companhia das letras|seguinte|arqueiro|sextante|panini|jbc|newpop|todavia|suma|harpercollins|paralela|aleph|morro branco|galera record|editora alt|universo dos livros|faro editorial|novo s[eé]culo|verus|globo livros|pipoca e nanquim)\b|📚|📖)/i;
  const NAO_LIVRO = /\b(camiseta|blusa|vestido|cal[cç]a|t[eê]nis|perfume|m[aá]scara para c[ií]lios|maquiagem|fone|celular|smartphone|notebook|caneca|cafeteira|panela|ra[cç][aã]o|fralda|shampoo|creme|sapato|bolsa|rel[oó]gio|cueca|meia|pijama)\b/i;
  const CUPOM = /\bcupo(m|ns)\b|%\s?off em|off acima de|acima de r\$/i;
  const PRECO = /R\$\s?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/gi;
  const LINK_TXT = /\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s)]*)?)/gi;
  const LINK_FORA = /grupo|whatsapp|chat\.whatsapp|t\.me\/|telegram|linktr\.ee|instagram\.com|tiktok\.com|youtube\.com|bsky\.app|lupagrupos|mangaslu\.com\.br\/?$/i;
  const LIXO = /^(compre aqui|link|🛒|⭐|vendido por|aproveite|utilizem|use (nosso|o) link|entre (em|no) nosso|siga|#|publi\b|esquenta|black|ofertas? (do dia|rel[aâ]mpago)|promo(ção)?!?$)/i;

  const num = (s) => parseFloat(String(s).replace(/\./g, "").replace(",", "."));
  const limpa = (s) =>
    String(s || "")
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "")
      .replace(/^[\s•\-–—*>:|]+|[\s•\-–—*:|(]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

  function lojaDe(url) {
    const u = String(url || "").toLowerCase();
    if (/amazon\.|amzn\.to|link\.amazon|a\.co\//.test(u)) return "Amazon";
    if (/meli\.la|mercadolivre|mercadolibre/.test(u)) return "Mercado Livre";
    if (/magazineluiza|magalu|mgl\.io|onelink\.me\/589508454/.test(u)) return "Magalu";
    if (/shopee|shp\.ee/.test(u)) return "Shopee";
    if (/estantevirtual/.test(u)) return "Estante Virtual";
    if (/americanas/.test(u)) return "Americanas";
    if (/submarino/.test(u)) return "Submarino";
    if (/travessa/.test(u)) return "Travessa";
    if (/leitura\.com/.test(u)) return "Leitura";
    if (/kabum/.test(u)) return "KaBuM!";
    return "Loja do post";
  }

  function edicao(texto) {
    const t = String(texto || "").toLowerCase();
    const out = [];
    if (/kindle|e-?book|\bdigital\b/.test(t)) out.push("e-book (Kindle)");
    if (/\b(box|kit|cole[cç][aã]o|trilogia completa|s[eé]rie completa)\b/.test(t)) out.push("box/kit");
    if (/\b(hqs?|quadrinhos?|mangás?|graphic novel)\b|\bmangá|\bmanga\s+(vol|n[ºo°]|\d)/.test(t)) out.push("quadrinhos/mangá");
    if (/capa dura/.test(t)) out.push("capa dura");
    if (/edi[cç][aã]o (de )?(luxo|especial|limitada|colecionador|de colecionador)/.test(t)) out.push("edição especial");
    if (/\b(usado|seminovo)\b/.test(t)) out.push("usado");
    return out;
  }

  // Todos os links do post (facetas + cartão), na ordem em que aparecem
  function linksDoPost(post) {
    const out = [];
    for (const f of (post.record && post.record.facets) || []) for (const x of f.features || []) if (x.uri) out.push(x.uri);
    const ext = post.embed && (post.embed.external || (post.embed.media && post.embed.media.external));
    if (ext && ext.uri) out.push(ext.uri);
    return out.filter((u) => /^https?:\/\//i.test(u));
  }

  // Link completo para um trecho como "link.amazon/B03xy" que aparece numa linha
  function linkDaLinha(linha, links) {
    LINK_TXT.lastIndex = 0;
    let m;
    while ((m = LINK_TXT.exec(linha))) {
      const txt = m[1].replace(/\.{3}$|…$/, "").replace(/^https?:\/\//, "");
      if (txt.length < 6 || !/\//.test(txt)) continue;
      const full = links.find((u) => u.replace(/^https?:\/\//, "").startsWith(txt));
      if (full) return full;
      if (!/\.\.\.$|…$/.test(m[1])) return "https://" + txt;
    }
    return null;
  }

  function capaDoPost(post) {
    const e = post.embed || {};
    const imgs = e.images || (e.media && e.media.images);
    if (imgs && imgs[0]) return imgs[0].thumb || imgs[0].fullsize || null;
    const ext = e.external || (e.media && e.media.external);
    return (ext && ext.thumb) || null;
  }

  // Preço "de verdade" de um trecho: ignora parcela, limite de cupom e o "De:" (preço antigo)
  function precos(trecho) {
    const t = String(trecho || "");
    const lista = [];
    PRECO.lastIndex = 0;
    let m;
    while ((m = PRECO.exec(t))) {
      const antes = t.slice(Math.max(0, m.index - 22), m.index).toLowerCase();
      const v = num(m[1]);
      if (!(v > 0 && v < 5000)) continue;
      if (/\d\s*x\s*(de\s*)?$|parcela/.test(antes)) continue; // parcela
      if (/acima de\s*$|off\s*$|desconto de\s*$|economi[az]e?\s*$/.test(antes)) continue; // cupom
      lista.push({ v, antigo: /(^|\W)de:?\s*$|era\s*$|antes\s*$/.test(antes), por: /por:?\s*(apenas\s*)?$|💸\s*$|apenas\s*$/.test(antes) });
    }
    const por = lista.find((x) => x.por);
    const atual = por || lista.find((x) => !x.antigo);
    const antigo = lista.find((x) => x.antigo && (!atual || x.v > atual.v));
    return { preco: atual ? atual.v : null, antigo: antigo ? antigo.v : null };
  }

  function tituloDe(linha) {
    let t = limpa(linha)
      .replace(/^(livro|nome do livro|t[ií]tulo)\s*:\s*/i, "")
      .replace(/\(?\s*R\$.*$/i, "")
      .replace(LINK_TXT, "")
      .replace(/\s*[|]\s*(amazon|mercado livre|magalu).*$/i, "")
      .replace(/\((e-?book|kindle|capa dura|capa comum)\)/gi, "")
      .replace(/\s+\|\s+/g, " ");
    t = limpa(t);
    const partes = t.split(/\s+[-–—]\s+|,\s+(?=[A-ZÁÉÍÓÚ][a-záéíóú]+\s+[A-ZÁÉÍÓÚ])/);
    return { titulo: limpa(partes[0]).slice(0, 140), detalhe: limpa(partes.slice(1).join(" · ")).slice(0, 140) };
  }

  function linhaDeTitulo(linhas) {
    const boas = linhas.filter((l) => {
      const c = limpa(l);
      if (c.length < 3) return false;
      if (LIXO.test(c) || /^R\$|^\d+%/.test(c)) return false;
      if (/^(de|por)\s*:?\s*R\$/i.test(c)) return false;
      if (/^(https?:\/\/|[a-z0-9-]+\.[a-z]{2,}\/)/i.test(c)) return false;
      const letras = c.replace(/[^A-Za-zÀ-ú]/g, "");
      if (letras.length > 8 && letras === letras.toUpperCase() && /BLACK|OFERTA|PROMO|ESQUENTA|LIQUIDA|DESCONTO/.test(c)) return false;
      return true;
    });
    return boas.find((l) => /📚|📖/.test(l)) || boas.find((l) => /\s[-–—]\s/.test(l)) || boas[0] || "";
  }

  const hojeSP = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

  // post: item de getAuthorFeed (app.bsky.feed.defs#postView). perfil: { handle, so_livros }
  function lerPost(post, perfil = {}) {
    const rec = post.record || {};
    const texto = String(rec.text || "");
    if (!texto || !/R\$/i.test(texto)) return [];
    const ext = post.embed && (post.embed.external || (post.embed.media && post.embed.media.external));
    const extTitulo = (ext && ext.title) || "";
    const links = linksDoPost(post).filter((u) => !LINK_FORA.test(u));
    const linhas = texto.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const base = {
      post_uri: post.uri,
      post_url: "https://bsky.app/profile/" + (post.author && post.author.handle) + "/post/" + String(post.uri).split("/").pop(),
      perfil: post.author && post.author.handle,
      publicado_em: rec.createdAt || post.indexedAt,
      dia: hojeSP(rec.createdAt || post.indexedAt),
      capa: capaDoPost(post),
    };
    const ehLivro = (t) => !NAO_LIVRO.test(t) && (perfil.so_livros || LIVRO.test(t));
    const out = [];

    // Vários livros num post: linhas com título + preço (ex.: "📖 Rivalidade ardente (R$34,45) link")
    const multi = linhas.filter((l) => {
      const p = precos(l);
      return p.preco && limpa(l.replace(/\(?\s*R\$.*$/i, "")).length >= 4 && !CUPOM.test(l);
    });
    if (multi.length >= 2) {
      multi.forEach((l, i) => {
        const p = precos(l);
        const { titulo, detalhe } = tituloDe(l);
        const link = linkDaLinha(l, links) || links[i + 1] || links[0] || null;
        if (!titulo || NAO_LIVRO.test(l) || !(perfil.so_livros || LIVRO.test(texto + " " + l))) return;
        out.push({ ...base, id: post.uri + "#" + i, titulo, detalhe, preco: p.preco, preco_antigo: p.antigo, link, loja: lojaDe(link), edicao: edicao(l) });
      });
      return out;
    }

    // Um livro no post
    if (CUPOM.test(texto) && !/📚|📖/.test(texto) && !extTitulo) return [];
    if (!ehLivro(texto + " " + extTitulo)) return [];
    const p = precos(texto);
    if (!p.preco) return [];
    let { titulo, detalhe } = tituloDe(linhaDeTitulo(linhas));
    if ((!titulo || titulo.length < 3) && extTitulo) ({ titulo, detalhe } = tituloDe(extTitulo));
    if (!titulo) return [];
    const link = links[0] || null;
    out.push({ ...base, id: post.uri + "#0", titulo, detalhe, preco: p.preco, preco_antigo: p.antigo, link, loja: lojaDe(link), edicao: edicao(texto + " " + extTitulo) });
    return out;
  }

  // Lê o feed de um perfil (só posts do próprio perfil, sem repost)
  async function lerPerfil(perfil, fetcher = fetch) {
    const url = "https://api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=" + encodeURIComponent(perfil.handle) + "&limit=50&filter=posts_no_replies";
    const r = await fetcher(url);
    if (!r.ok) throw new Error("Bluesky " + r.status);
    const j = await r.json();
    const out = [];
    for (const f of j.feed || []) {
      if (f.reason) continue;
      out.push(...lerPost(f.post, perfil));
    }
    return out;
  }

  return { lerPost, lerPerfil, lojaDe, edicao, precos, hojeSP };
})();
