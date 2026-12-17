// FarejaLivro — motor de busca e checagem de preços.
// Usado pela página do app e pelo service worker (checagem diária).
(function () {
  if (globalThis.RadarEngine) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const today = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD no fuso local
  const monthOf = (d) => d.slice(0, 7);

  function norm(s) {
    return (s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }
  const STOP = new Set(["de", "da", "do", "das", "dos", "o", "a", "os", "as", "e", "em", "no", "na", "um", "uma", "the", "of", "and"]);
  const words = (s) => norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));

  const KIT_RE = /\b(kit|box|caixa|colecao|serie completa|trilogia|saga completa|volumes? \d+ (a|e) \d+)\b/;
  const isKit = (s) => KIT_RE.test(norm(s));

  function scoreItem(item, title, author) {
    const hay = " " + norm(item.title + " " + item.author + " " + item.text) + " ";
    const tw = words(title);
    const hit = tw.filter((w) => hay.includes(" " + w + " ")).length;
    const titleScore = tw.length ? hit / tw.length : 0;
    let authorMatch = null;
    if (author && author.trim()) {
      const aw = words(author);
      const last = aw[aw.length - 1];
      authorMatch = !!last && hay.includes(" " + last + " ");
    }
    const ebook = /\b(kindle|e ?book|ebook|audiolivro|audiobook)\b/.test(norm(item.title + " " + item.extra));
    let score = titleScore * (authorMatch === null ? 1 : 0.7) + (authorMatch ? 0.3 : 0);
    if (ebook) score -= 0.2;
    // kit/box só sobe se a pessoa procurou um kit
    const kit = isKit(item.title + " " + item.extra) && !isKit(title);
    if (kit) score -= 0.25;
    return { score, titleScore, authorMatch, ebook, kit };
  }

  // ---------- Mesma edição? ----------
  // Palavras que aparecem em títulos de anúncio sem mudar o livro.
  const GENERIC = new Set(("livro livros capa comum brochura flexivel edicao ed nova novo novos usado usados seminovo lacrado lacrada " +
    "original originais frete gratis envio imediato full pronta entrega promocao oferta unidade exemplar autor autora editora " +
    "portugues paperback edition book fisico impresso versao isbn vendido estoque").split(" "));
  // Palavras que mudam a edição: se uma tem e a outra não, não é o mesmo livro.
  const DISTINCT = new Set(("comemorativa especial luxo colecionador ilustrada ilustrado quadrinhos hq graphic novel manga box kit colecao " +
    "trilogia bilingue ingles english espanhol adaptacao adaptado adaptada infantil juvenil resumo analise guia estudo estudos dura bolso " +
    "pocket economica audiolivro audiobook ebook kindle digital slipcase volume vol tomo parte fac simile anotada").split(" "));
  // números de volume/parte ("livro 1", "vol. 01"): direto do título, porque words() descarta 1 dígito
  const nums = (t) => new Set(norm(t).split(" ").filter((w) => /^\d{1,3}$/.test(w)).map((w) => String(parseInt(w, 10))));

  // Referência da edição que a pessoa marcou (guardada no item)
  function makeRef(it) {
    const extra = it.extra || "";
    return {
      title: it.title || "",
      author: it.author || "",
      // autor e editora do anúncio marcado (não a sinopse: palavras demais afrouxariam a regra)
      text: ((it.author || "") + " " + extra).slice(0, 200),
      ebook: /\b(kindle|e ?book|ebook|audiolivro|audiobook)\b/.test(norm((it.title || "") + " " + extra)),
      kit: isKit((it.title || "") + " " + extra),
    };
  }

  // cand: um resultado da busca. ref: a edição marcada. book: {title, author} que a pessoa digitou.
  function sameEdition(cand, ref, book) {
    if (!cand || !cand.title) return false;
    const sc = scoreItem(cand, book.title, book.author);
    if (sc.ebook !== !!ref.ebook || sc.kit !== !!ref.kit) return false;
    // autor escrito no cartão e diferente do livro: é outro livro
    if (book.author && cand.author && cand.author.trim()) {
      const aw = words(book.author);
      const last = aw[aw.length - 1];
      if (last && !(" " + norm(cand.author) + " ").includes(" " + last + " ")) return false;
    }
    const C = words(cand.title), R = words(ref.title);
    const Cs = new Set(C), Rs = new Set(R);
    // palavras do título procurado que a edição marcada também tem
    const T = words(book.title).filter((w) => Rs.has(w));
    // todas as palavras do título procurado no anúncio (aceita 1 faltando em título longo)
    const miss = T.filter((w) => !Cs.has(w)).length;
    if (miss > (T.length >= 4 ? 1 : 0)) return false;
    // número de volume/parte tem de ser o mesmo
    const nc = nums(cand.title), nr = nums(ref.title);
    if (nc.size !== nr.size || [...nc].some((n) => !nr.has(n))) return false;
    // palavras que mudam a edição
    for (const w of DISTINCT) if (Cs.has(w) !== Rs.has(w)) return false;
    // nenhuma palavra a mais no anúncio, fora as genéricas e as do autor/editora da edição marcada
    const ok = new Set([...R, ...T, ...words(book.author), ...words(ref.author), ...words(ref.text)]);
    const extra = C.filter((w) => !ok.has(w) && !GENERIC.has(w) && !/^\d{4,}$/.test(w));
    return extra.length === 0;
  }

  function buildSearchUrl(store, title, author) {
    const query = (store.withAuthor && author ? title + " " + author : title).trim();
    return store.searchUrl
      .replace("{q-}", encodeURIComponent(norm(query).replace(/ /g, "-")))
      .replace("{q}", encodeURIComponent(query));
  }

  async function fetchHtml(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(url, { credentials: "include", signal: ctrl.signal, cache: "no-store" });
      const html = await r.text();
      return { ok: r.ok, status: r.status, html, finalUrl: r.url || url };
    } finally {
      clearTimeout(t);
    }
  }

  // Abre a página numa janela minimizada, espera carregar e lê o conteúdo já montado
  async function renderExtract(url, mode, recipe) {
    const win = await chrome.windows.create({ url, state: "minimized", focused: false });
    const tabId = win.tabs[0].id;
    try {
      await new Promise((resolve) => {
        const done = () => {
          chrome.tabs.onUpdated.removeListener(fn);
          clearTimeout(timer);
          resolve();
        };
        const fn = (id, info) => {
          if (id === tabId && info.status === "complete") done();
        };
        const timer = setTimeout(done, 30000);
        chrome.tabs.onUpdated.addListener(fn);
      });
      let last = null;
      for (let i = 0; i < 6; i++) {
        await sleep(i === 0 ? 2000 : 1500);
        await chrome.scripting.executeScript({ target: { tabId }, files: ["extractor.js"] });
        const [res] = await chrome.scripting.executeScript({
          target: { tabId },
          args: [mode, recipe || null],
          func: (mode, recipe) => {
            const blocked = RadarExtract.looksBlocked(document);
            const data = mode === "search" ? RadarExtract.search(document, recipe, location.href) : RadarExtract.product(document, recipe, location.href);
            return { blocked, data };
          },
        });
        last = res && res.result;
        if (last && !last.blocked && (mode === "search" ? last.data.length : last.data.price || last.data.unavailable || last.data.mismatch)) break;
      }
      return last || { blocked: false, data: mode === "search" ? [] : { price: null } };
    } finally {
      chrome.windows.remove(win.id).catch(() => {});
    }
  }

  // parse(html, mode, recipe, url) => {blocked, data}
  async function readPage(url, mode, recipe, parse, preferRender) {
    if (!preferRender) {
      try {
        const r = await fetchHtml(url);
        if (r.ok) {
          const res = await parse(r.html, mode, recipe, r.finalUrl);
          const good = res && !res.blocked && (mode === "search" ? res.data.length : res.data.price || res.data.unavailable || res.data.mismatch);
          if (good) return { ...res, via: "rápido" };
        }
      } catch (e) {}
    }
    try {
      const res = await renderExtract(url, mode, recipe);
      return { ...res, via: "aba" };
    } catch (e) {
      return { blocked: false, data: mode === "search" ? [] : { price: null }, error: String(e && e.message || e) };
    }
  }

  // Lê o preço na página do produto (usado nas lojas "confirm" e quando o preço parece errado)
  // expect = {title, author}: o livro que deveria estar na página. Sem certeza, price = null.
  async function productPrice(store, url, parse, expect) {
    try {
      const recipe = { ...(store.recipe || {}), expect: expect || null };
      const res = await readPage(url, "product", recipe, parse, store.render);
      const d = res.data || {};
      return { price: d.price || null, blocked: !!res.blocked, how: d.how, unavailable: !!d.unavailable, mismatch: !!d.mismatch, used: d.used ?? null };
    } catch (e) {
      return { price: null, blocked: false };
    }
  }

  const median = (a) => {
    const s = [...a].sort((x, y) => x - y);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  // Trava de bom senso: preço que caiu mais da metade ou ficou abaixo de 40% das outras lojas
  function isSuspicious(item, price, book) {
    if (!price) return false;
    if (item.lastPrice && price < item.lastPrice * 0.5) return true;
    const others = (book.items || []).filter((o) => o !== item && o.lastPrice).map((o) => o.lastPrice);
    if (others.length && price < median(others) * 0.4) return true;
    return false;
  }

  async function searchStore(store, title, author, parse) {
    const url = buildSearchUrl(store, title, author);
    const res = await readPage(url, "search", store.recipe, parse, store.render);
    const items = (res.data || [])
      .map((it) => ({ ...it, ...scoreItem(it, title, author) }))
      .filter((it) => it.titleScore >= 0.5)
      .sort((a, b) => b.score - a.score || (a.price || 1e9) - (b.price || 1e9));
    let error = null;
    if (res.blocked) error = "A loja pediu verificação (login ou captcha). Abra o site uma vez no Chrome e tente de novo.";
    else if (res.error) error = "Não consegui abrir o site da loja agora. Confira a internet e tente de novo.";
    else if (!res.data || !res.data.length) error = "Não consegui ler os resultados desta loja.";
    else if (!items.length) error = "Nenhum resultado parecido com esse livro.";
    return { storeId: store.id, storeName: store.name, searchUrl: url, ok: !!items.length, items: items.slice(0, 12), all: items, error, via: res.via };
  }

  // ---------- Dados ----------
  async function getState() {
    const s = await chrome.storage.local.get(["stores", "books", "meta"]);
    let stores = s.stores;
    if (!stores) {
      stores = globalThis.RADAR_BUILTIN_STORES.map((b) => ({ id: b.id, enabled: true, builtin: true }));
    }
    // junta configurações salvas com as receitas atuais das lojas padrão
    const full = stores
      .map((st) => {
        if (st.builtin) {
          const b = globalThis.RADAR_BUILTIN_STORES.find((x) => x.id === st.id);
          return b ? { ...b, ...st, builtin: true } : null;
        }
        return st;
      })
      .filter(Boolean);
    for (const b of globalThis.RADAR_BUILTIN_STORES) {
      if (!full.find((x) => x.id === b.id)) full.push({ ...b, enabled: true, builtin: true });
    }
    return { stores: full, books: s.books || [], meta: s.meta || {} };
  }

  async function saveStores(stores) {
    const slim = stores.map((st) =>
      st.builtin ? { id: st.id, enabled: st.enabled, builtin: true, status: st.status } : st
    );
    await chrome.storage.local.set({ stores: slim });
  }

  async function saveBooks(books) {
    await chrome.storage.local.set({ books });
  }

  async function saveMeta(meta) {
    await chrome.storage.local.set({ meta });
  }

  function recordPrice(item, price) {
    const d = today();
    item.history = (item.history || []).filter((h) => h.d !== d);
    item.history.push({ d, p: price });
    item.history.sort((a, b) => (a.d < b.d ? -1 : 1));
    // guarda 2 anos de histórico
    if (item.history.length > 730) item.history = item.history.slice(-730);
    item.lastPrice = price;
    item.lastOk = d;
    item.lastError = null;
  }

  // item sem oferta hoje (esgotado ou sem a edição) não conta como "mais barato agora"
  const isOff = (it) => !!(it.unavailable && (!it.lastOk || it.unavailable >= it.lastOk));
  function currentBest(book) {
    let best = null;
    for (const it of book.items || []) {
      if (isOff(it)) continue;
      if (it.lastPrice && (!best || it.lastPrice < best.lastPrice)) best = it;
    }
    return best;
  }

  // Acha a oferta mais barata da edição marcada numa loja.
  // found: resultados da busca (podem ser vazios). Devolve {best, offers, unavailable, blocked}.
  async function bestOffer(store, it, book, found, parse) {
    const expect = { title: book.title, author: book.author };
    const ref = it.ref || makeRef(it);
    let cands = (found || []).filter((f) => f.price && (it.track === "oferta" ? f.key === it.key : sameEdition(f, ref, book)));
    cands = cands.sort((a, b) => a.price - b.price).map((f) => ({ url: f.url, key: f.key, title: f.title, price: f.price, used: f.used ?? null, from: "busca" }));
    const offers = cands.length;
    let blocked = false, unavailable = false, answered = false;
    const check = async (c) => {
      const r = await productPrice(store, c.url, parse, expect);
      if (r.blocked) blocked = true;
      if (r.unavailable) unavailable = true;
      if (r.price || r.unavailable || r.mismatch) answered = true;
      return r.price ? { ...c, price: r.price, used: r.used ?? c.used ?? null, from: "página" } : null;
    };
    // lojas "confirm": o preço que vale é o da página; confere as 3 ofertas mais baratas
    if (store.confirm && cands.length) {
      const top = [];
      for (const c of cands.slice(0, 3)) {
        const v = await check(c);
        if (v) top.push(v);
      }
      cands = top.sort((a, b) => a.price - b.price);
    }
    // nada na busca: confere a página da oferta guardada (e a original marcada)
    if (!cands.length) {
      const urls = [...new Set([it.offerUrl, it.url].filter(Boolean))];
      for (const u of urls) {
        const v = await check({ url: u, key: it.key, title: it.offerTitle || it.title, price: null });
        if (v) {
          cands.push(v);
          break;
        }
      }
    }
    // preço estranho vindo da busca: confere na página antes de aceitar (e passa para a próxima se não confirmar)
    while (cands.length && cands[0].from === "busca" && isSuspicious(it, cands[0].price, book)) {
      const v = await check(cands[0]);
      if (v && !isSuspicious(it, v.price, book)) {
        cands[0] = v;
        break;
      }
      if (v) return { best: null, suspect: { p: v.price, d: today() }, offers, blocked, unavailable, answered };
      cands.shift();
    }
    // a busca não diz se a mais barata é nova ou usada: a página do livro diz (e o preço dela vale)
    if (cands.length && store.condFromProduct && cands[0].from === "busca" && cands[0].used == null) {
      const v = await check(cands[0]);
      if (v) cands[0] = v;
    }
    return { best: cands[0] || null, offers: Math.max(offers, cands.length), blocked, unavailable: unavailable && !cands.length, answered };
  }

  // Checa todos os livros em todas as lojas
  async function runCheck(parse, onProgress) {
    const state = await getState();
    const { books, stores } = state;
    const storeById = Object.fromEntries(stores.map((s) => [s.id, s]));
    const storeStatus = {};
    let done = 0;
    const total = books.reduce((n, b) => n + (b.items || []).length, 0);

    for (const book of books) {
      // agrupa por loja: uma busca por loja e por livro
      const byStore = {};
      for (const it of book.items || []) (byStore[it.storeId] = byStore[it.storeId] || []).push(it);
      for (const storeId of Object.keys(byStore)) {
        const store = storeById[storeId];
        const items = byStore[storeId];
        if (!store || store.enabled === false) {
          done += items.length;
          continue;
        }
        // uma busca por loja e por livro; todas as ofertas entram na conta
        let found = [];
        try {
          const url = buildSearchUrl(store, book.title, book.author);
          const res = await readPage(url, "search", store.recipe, parse, store.render);
          found = (res.data || []).map((f) => ({ ...f, ...scoreItem(f, book.title, book.author) }));
          if (res.blocked) storeStatus[storeId] = "bloqueada";
        } catch (e) {}
        for (const it of items) {
          if (!it.ref) it.ref = makeRef(it);
          if (!it.track) it.track = "edicao";
          const r = await bestOffer(store, it, book, found, parse);
          if (r.blocked) storeStatus[storeId] = "bloqueada";
          if (r.best) {
            recordPrice(it, r.best.price);
            it.suspect = null;
            it.unavailable = null;
            it.offerUrl = r.best.url;
            it.offerTitle = r.best.title;
            it.offers = r.offers;
            it.used = r.best.used ?? null;
            if (!storeStatus[storeId]) storeStatus[storeId] = "ok";
          } else if (r.suspect) {
            // não grava, não avisa: fica "a confirmar" até a próxima conferência
            it.suspect = r.suspect;
            it.lastError = null;
          } else if (r.unavailable || (found.length && r.answered && !r.blocked)) {
            // a loja respondeu, mas não tem essa edição à venda hoje: nada de preço "parecido"
            it.unavailable = today();
            it.offers = 0;
            it.lastError = null;
            if (!storeStatus[storeId]) storeStatus[storeId] = "ok";
          } else {
            it.lastError = today();
            storeStatus[storeId] = storeStatus[storeId] === "ok" ? "ok" : storeStatus[storeId] || "erro";
          }
          done++;
          onProgress && onProgress(done, total, book, store);
        }
      }
    }
    // salva preços sem atropelar mudanças feitas no app durante a checagem
    const fresh = await getState();
    for (const fb of fresh.books) {
      const b = books.find((x) => x.id === fb.id);
      if (!b) continue;
      for (const fi of fb.items || []) {
        const i = (b.items || []).find((x) => x.key === fi.key && x.storeId === fi.storeId);
        if (i)
          Object.assign(fi, {
            history: i.history, lastPrice: i.lastPrice, lastOk: i.lastOk, lastError: i.lastError, suspect: i.suspect || null,
            unavailable: i.unavailable || null, offerUrl: i.offerUrl || null, offerTitle: i.offerTitle || null, offers: i.offers ?? null, used: i.used ?? null,
            ref: fi.ref || i.ref, track: fi.track || i.track,
          });
      }
    }
    await saveBooks(fresh.books);
    for (const st of fresh.stores) if (storeStatus[st.id]) st.status = { s: storeStatus[st.id], d: today() };
    await saveStores(fresh.stores);
    fresh.meta.lastCheckDay = today();
    fresh.meta.lastCheckAt = Date.now();
    await saveMeta(fresh.meta);
    return { books: fresh.books, storeStatus };
  }

  // Resumo de um mês para o relatório
  function monthSummary(book, month) {
    const rows = [];
    for (const it of book.items || []) {
      const h = (it.history || []).filter((x) => monthOf(x.d) === month);
      const before = (it.history || []).filter((x) => monthOf(x.d) < month);
      if (!h.length) {
        rows.push({ item: it, empty: true });
        continue;
      }
      const ps = h.map((x) => x.p);
      const start = before.length ? before[before.length - 1].p : h[0].p;
      const end = h[h.length - 1].p;
      const min = Math.min(...ps);
      const max = Math.max(...ps);
      rows.push({
        item: it,
        history: h,
        start,
        end,
        min,
        minDay: h.find((x) => x.p === min).d,
        max,
        change: end - start,
        changePct: start ? ((end - start) / start) * 100 : 0,
      });
    }
    return rows;
  }

  globalThis.RadarEngine = {
    today,
    monthOf,
    norm,
    scoreItem,
    buildSearchUrl,
    searchStore,
    readPage,
    getState,
    saveStores,
    saveBooks,
    saveMeta,
    runCheck,
    currentBest,
    isOff,
    monthSummary,
    recordPrice,
    productPrice,
    isSuspicious,
    isKit,
    sameEdition,
    makeRef,
    bestOffer,
  };
})();
