// FarejaLivro — promoções do dia.
// Lê no banco a lista de perfis de ofertas escolhida pela equipe, lê os posts públicos desses perfis
// no Bluesky e fica só com as promoções de livro postadas hoje. Não envia nada do leitor.
globalThis.FarejaPromos = (() => {
  const BASE = "https://qcdgjkzyfroqvuoxslgv.supabase.co/rest/v1/";
  const KEY = "sb_publishable_gDulGnB80DG8P66bi7C7gg_S8s63lpD"; // chave pública
  const P = globalThis.FarejaPromoParser;

  async function rest(path) {
    const r = await fetch(BASE + path, { headers: { apikey: KEY, Accept: "application/json" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }

  const hoje = () => P.hojeSP(Date.now());

  async function atualizar() {
    const [perfis, ocultas] = await Promise.all([
      rest("perfis_ofertas?select=handle,nome,so_livros&ativo=eq.true&order=ordem"),
      rest("promocoes_ocultas?select=id").catch(() => []),
    ]);
    const fora = new Set(ocultas.map((o) => o.id));
    const lidos = await Promise.allSettled(perfis.map((p) => P.lerPerfil(p)));
    const dia = hoje();
    const vistos = new Set();
    const itens = [];
    let erros = 0;
    lidos.forEach((r, i) => {
      if (r.status !== "fulfilled") return erros++;
      for (const x of r.value) {
        if (x.dia !== dia || fora.has(x.id)) continue;
        const chave = (x.link || "") + "|" + norm(x.titulo) + "|" + x.preco;
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        itens.push({ ...x, perfilNome: perfis[i].nome || x.perfil });
      }
    });
    itens.sort((a, b) => (a.publicado_em < b.publicado_em ? 1 : -1));
    const cache = { at: Date.now(), dia, itens, perfis: perfis.length, erros };
    await chrome.storage.local.set({ promoCache: cache });
    return cache;
  }

  async function lerCache() {
    const { promoCache } = await chrome.storage.local.get("promoCache");
    // promoção é do dia: cópia de ontem não vale
    return promoCache && promoCache.dia === hoje() ? promoCache : null;
  }

  async function obter(maxIdadeMin = 0) {
    const c = await lerCache();
    if (c && maxIdadeMin > 0 && Date.now() - c.at < maxIdadeMin * 60000) return { ...c, offline: false };
    try {
      return { ...(await atualizar()), offline: false };
    } catch (e) {
      if (c) return { ...c, offline: true };
      throw e;
    }
  }

  // ---------- Cruzar com Meus livros ----------
  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }
  const STOP = new Set(["de", "da", "do", "das", "dos", "o", "a", "os", "as", "e", "em", "no", "na", "um", "uma", "the", "of", "and", "livro", "vol", "volume", "edicao", "capa", "dura", "comum", "ebook", "kindle"]);
  const palavras = (s) => norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));

  // A promoção é deste livro? Todas as palavras do título e, se houver autor no post, o sobrenome também.
  function ehDoLivro(promo, book) {
    const tw = palavras(book.title);
    if (!tw.length) return false;
    const pt = new Set(palavras(promo.titulo));
    if (!tw.every((w) => pt.has(w))) return false;
    const sobra = [...pt].filter((w) => !tw.includes(w) && !/^\d+$/.test(w));
    if (sobra.length > 3) return false; // outro livro com nome parecido ("Duna" x "O messias de Duna")
    const aw = palavras(book.author);
    if (aw.length && promo.detalhe) {
      const tudo = " " + norm(promo.titulo + " " + promo.detalhe) + " ";
      if (!aw.some((w) => w.length > 2 && tudo.includes(" " + w + " "))) return false;
    }
    return true;
  }

  // { [bookId]: [promo...] } com o melhor preço que a extensão já tinha visto
  function casar(itens, books, currentBest) {
    const out = {};
    for (const b of books) {
      const lista = itens.filter((p) => ehDoLivro(p, b));
      if (!lista.length) continue;
      const best = currentBest ? currentBest(b) : null;
      // livro físico primeiro (o e-book aparece, mas não é comparado com o preço do livro físico)
      out[b.id] = lista
        .map((p) => ({ ...p, ebook: ehEbook(p), melhorAntes: best && !ehEbook(p) ? { preco: best.lastPrice, loja: best.storeName } : null }))
        .sort((x, y) => x.ebook - y.ebook || x.preco - y.preco);
    }
    return out;
  }

  const ehEbook = (p) => (p.edicao || []).some((e) => /e-book/i.test(e));

  // Links de busca no Promobit (lista de desejos com alerta) e no Pelando
  const slug = (s) => norm(s).replace(/\s+/g, "-");
  const promobitUrl = (titulo, autor) => "https://www.promobit.com.br/buscar/?q=" + encodeURIComponent((titulo + " " + (autor || "")).trim()).replace(/%20/g, "+");
  const pelandoUrl = (titulo) => "https://www.pelando.com.br/busca/" + encodeURIComponent(slug(titulo));

  return { obter, lerCache, casar, ehDoLivro, ehEbook, promobitUrl, pelandoUrl, norm };
})();
