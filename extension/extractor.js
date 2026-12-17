// FarejaLivro — leitura de preços em páginas de lojas.
// Roda em 3 lugares: na página do app, no documento offscreen e injetado em abas.
(function () {
  if (globalThis.RadarExtract) return;

  const PRICE_RE = /R\$\s*([\d.]+(?:,\d{1,2})?)/;
  const INSTALLMENT_RE = /\d+\s*x\s*(de\s*)?R\$/i;
  // classes que indicam preço antigo/riscado (comparadas palavra por palavra, para não pegar "font-bold")
  const OLD_TOKEN = /^(.*[-_])?(old|orig|original|antigo|riscado|strike|strikethrough|was|before|previous|line-through|listprice)([-_].*)?$|valororiginal|precode|pricefrom|price-from|list-price|preco-de|price-old|old-price/i;
  const hasOldClass = (s) => String(s || "").split(/\s+/).some((t) => t && OLD_TOKEN.test(t));

  function clean(s) {
    return (s || "").replace(/\s+/g, " ").trim();
  }

  // ---------- palavras e títulos ----------
  function norm(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  const STOP = new Set(["de", "da", "do", "das", "dos", "o", "a", "os", "as", "e", "em", "no", "na", "um", "uma", "the", "of", "and", "titulo"]);
  const words = (s) => norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));
  // quanto do título esperado aparece no texto (0 a 1)
  function titleHit(text, expected) {
    const tw = words(expected);
    if (!tw.length) return 1;
    const hay = " " + norm(text) + " ";
    return tw.filter((w) => hay.includes(" " + w + " ")).length / tw.length;
  }

  // ---------- vitrines de sugestão ----------
  // Blocos de "quem viu também", "mais vendidos", "produtos relacionados", carrosséis etc.
  // Preço que estiver dentro deles nunca é o preço do livro.
  const REC_ATTR = /recomend|recommend|sugest|suggest|related|relacionad|similar|carousel|carrossel|slick|swiper|slider|shelf|vitrine|showcase|quem-?viu|compre-?junto|frequently|alsobought|also-?bought|also-?viewed|sponsor|patrocin|upsell|cross-?sell|maisvendid|mais-?vendid|best-?sell|you-?may|veja-?tamb|recently|historico|history|ads-|advert/i;
  const REC_HEAD = /quem viu|compre junto|comprados juntos|produtos relacionados|relacionados|voc[eê] (tamb[eé]m|pode gostar)|recomendad|sugest|mais vendidos|veja tamb[eé]m|outros livros|clientes que|frequentemente|patrocinad|vistos recentemente|inspirado/i;
  function attrsOf(p) {
    const cls = (p.className && (p.className.baseVal ?? p.className)) || "";
    const g = (a) => (p.getAttribute && p.getAttribute(a)) || "";
    return cls + " " + (p.id || "") + " " + g("data-testid") + " " + g("data-component-type") + " " + g("data-component") + " " + g("aria-label") + " " + g("data-section");
  }
  // título de um bloco: só quando o bloco COMEÇA com um título (h2 "Quem viu também" + produtos),
  // direto ou dentro de um cabeçalho curto e sem preço.
  function headOf(p) {
    const c = p.firstElementChild;
    if (!c) return "";
    if (/^H[1-6]$/.test(c.tagName)) return clean(c.textContent).slice(0, 80);
    const g = c.firstElementChild;
    const ct = clean(c.textContent);
    if (g && /^H[1-6]$/.test(g.tagName) && ct.length < 140 && !/R\$/.test(ct)) return clean(g.textContent).slice(0, 80);
    return "";
  }
  function inRec(el, stopAt) {
    let p = el;
    for (let i = 0; i < 14 && p && p !== stopAt && p.tagName !== "BODY"; i++) {
      if (REC_ATTR.test(attrsOf(p))) return true;
      if (i > 0 && REC_HEAD.test(headOf(p))) return true;
      if (/^(ASIDE|NAV|FOOTER|HEADER)$/.test(p.tagName)) return true;
      p = p.parentElement;
    }
    return false;
  }

  // ---------- livro indisponível ----------
  const UNAVAIL = [
    /(produto|livro|item|artigo|exemplar)\s+indispon[ií]vel/i,
    /atualmente indispon[ií]vel|indispon[ií]vel no momento|temporariamente (fora de estoque|indispon[ií]vel)/i,
    /\besgotad[oa]s?\b|fora de estoque|\bsem estoque\b/i,
    /avise-?me quando|me avise quando|avisar quando (chegar|estiver)/i,
    /an[uú]ncio (pausado|finalizado)|publica[cç][aã]o (pausada|finalizada)/i,
    /nenhum exemplar dispon[ií]vel|n[aã]o h[aá] exemplares|este (produto|livro|item) n[aã]o est[aá] dispon[ií]vel/i,
    /currently unavailable|out of stock|produto n[aã]o encontrado|p[aá]gina n[aã]o encontrada/i,
  ];
  const unavailableText = (t) => UNAVAIL.some((re) => re.test(t));

  // ---------- novo ou usado ----------
  const USED_RE = /\b(usad[oa]s?|seminov[oa]s?|semi-nov[oa]s?)\b/i;
  const NEW_RE = /\bnov[oa]s?\b|\blacrad[oa]\b/i;
  // true = usado, false = novo, null = não dá para saber (ex.: "57 novos, 42 usados")
  function usedFrom(title, other) {
    if (USED_RE.test(title)) return true;
    const u = USED_RE.test(other), n = NEW_RE.test(other) || NEW_RE.test(title);
    if (u && !n) return true;
    if (n && !u) return false;
    return null;
  }
  // texto de um bloco sem as vitrines de sugestão
  function textWithoutRec(root) {
    if (!root) return "";
    const c = root.cloneNode(true);
    for (const el of [...c.querySelectorAll("*")]) {
      if (!el.isConnected) continue;
      if (REC_ATTR.test(attrsOf(el)) || (el.children.length && REC_HEAD.test(headOf(el)) && clean(el.textContent).length > 120)) el.remove();
    }
    for (const el of [...c.querySelectorAll("script,style,noscript,template,aside,nav,footer,header")]) el.remove();
    return clean(c.textContent);
  }

  function parsePrice(text) {
    if (text == null) return null;
    if (typeof text === "number") return text > 0 ? Math.round(text * 100) / 100 : null;
    const t = String(text).replace(/ /g, " ");
    let m = t.match(PRICE_RE);
    let raw = m ? m[1] : null;
    if (!raw) {
      const m2 = t.trim().match(/^([\d.]+,\d{2})$|^(\d+(?:\.\d{1,2})?)$/);
      if (!m2) return null;
      raw = m2[1] || m2[2];
      if (m2[2]) {
        const v = parseFloat(m2[2]);
        return v > 0 ? v : null;
      }
    }
    const v = parseFloat(raw.replace(/\./g, "").replace(",", "."));
    return v > 0 && v < 100000 ? Math.round(v * 100) / 100 : null;
  }

  function absUrl(href, base) {
    try {
      return new URL(href, base).href;
    } catch (e) {
      return null;
    }
  }

  function isStruck(el) {
    let p = el;
    for (let i = 0; i < 3 && p; i++) {
      if (/^(S|DEL|STRIKE)$/.test(p.tagName)) return true;
      const cls = (p.className && (p.className.baseVal ?? p.className)) || "";
      if (hasOldClass(cls) || /orig|antig|old/i.test(p.id || "")) return true;
      if (p.getAttribute && p.getAttribute("data-a-strike") === "true") return true;
      const view = p.ownerDocument && p.ownerDocument.defaultView;
      if (view && view.getComputedStyle) {
        try {
          if (/line-through/.test(view.getComputedStyle(p).textDecorationLine || "")) return true;
        } catch (e) {}
      }
      p = p.parentElement;
    }
    return false;
  }

  // Parcela: "5x de R$ 52,22", "em até 3x de R$ 62,16 sem juros", "10 vezes de R$ 9,90".
  // Olha só o texto colado no preço (antes e depois), e não o bloco inteiro: o mesmo bloco
  // pode ter "R$ 248,05 no Pix" e "5x de R$ 52,22", e a palavra Pix não pode liberar a parcela.
  const INST_OWN = /\d{1,2}\s*x\s*(de\s*)?R\$|\bparcelas?\b|\bparcelad[oa]s?\b|sem juros|com juros/i;
  const INST_BEFORE = /(\d{1,2}\s*x|\bvezes|\bparcelas?|\bparcelad[oa]s?)\s*(de\s*)?(R\$\s*)?$/i;
  const INST_AFTER = /^\s*(sem juros|com juros|mensais|por m[eê]s|\/\s*m[eê]s|ao m[eê]s)/i;
  const INST_ATTR = /installment|parcel/i;
  function isInstallment(el) {
    const own = clean(el.textContent);
    if (INST_OWN.test(own)) return true;
    let p = el;
    for (let i = 0; i < 3 && p; i++) {
      const cls = (p.className && (p.className.baseVal ?? p.className)) || "";
      const tid = (p.getAttribute && (p.getAttribute("data-testid") || p.getAttribute("data-test") || "")) || "";
      if (INST_ATTR.test(cls + " " + tid + " " + (p.id || ""))) return true;
      p = p.parentElement;
    }
    p = el.parentElement;
    for (let i = 0; i < 2 && p; i++) {
      const full = clean(p.textContent);
      const idx = full.indexOf(own);
      if (idx >= 0) {
        if (INST_BEFORE.test(full.slice(Math.max(0, idx - 30), idx))) return true;
        if (INST_AFTER.test(full.slice(idx + own.length, idx + own.length + 25))) return true;
      }
      p = p.parentElement;
    }
    return false;
  }

  // Valores de parcela escritos no bloco ("5x de R$ 52,22"): nunca podem ser o preço.
  function installmentValues(container) {
    const txt = clean(container.textContent).replace(/\u00a0/g, " ");
    const out = [];
    const re = /(\d{1,2})\s*x\s*(?:de\s*)?R\$\s*([\d.]+,\d{2})/gi;
    let m;
    while ((m = re.exec(txt))) out.push({ n: +m[1], v: parsePrice(m[2]) });
    return out;
  }

  // Tira da lista os valores que são parcela: os escritos como "Nx de R$" e os que, multiplicados
  // por 2 a 24, dão outro preço do mesmo bloco (ex.: 52,22 x 5 = 261,11).
  function dropInstallments(vals, container) {
    const inst = installmentValues(container);
    let out = vals.filter((v) => !inst.some((i) => i.v && Math.abs(i.v - v) < 0.011));
    const mentionsX = inst.length || /\d{1,2}\s*x\b|\bvezes\b|parcela/i.test(clean(container.textContent));
    if (mentionsX && out.length > 1) {
      out = out.filter((v) => !out.some((w) => w !== v && w > v && (() => {
        const n = Math.round(w / v);
        return n >= 2 && n <= 24 && Math.abs(w / v - n) < 0.06;
      })()));
    }
    return out;
  }

  // Menores elementos que contêm um preço completo (funciona com preço quebrado em vários spans)
  function priceElements(root) {
    const out = [];
    const all = root.querySelectorAll("span,strong,b,p,div,ins,em,small,dd,td,label,a,h2,h3,h4");
    for (const el of all) {
      const txt = el.textContent;
      if (!txt || txt.length > 60 || !PRICE_RE.test(txt.replace(/ /g, " "))) continue;
      let childHas = false;
      for (const c of el.children) {
        if (PRICE_RE.test((c.textContent || "").replace(/ /g, " "))) {
          childHas = true;
          break;
        }
      }
      if (!childHas) out.push(el);
    }
    return out;
  }

  // "ou R$ 66,20 no Pix" escrito colado no preço principal
  const PIX_RE = /R\$\s*([\d.]+,\d{2})\s*(?:à vista\s*)?(?:no|via|pelo)\s*pix/i;
  function pixNear(el) {
    let p = el.parentElement;
    for (let i = 0; i < 2 && p; i++) {
      const m = clean(p.textContent).replace(/\u00a0/g, " ").match(PIX_RE);
      if (m) return parsePrice(m[1]);
      p = p.parentElement;
    }
    return null;
  }
  function pixPrice(card) {
    const m = clean(card.textContent).replace(/\u00a0/g, " ").match(PIX_RE);
    return m ? parsePrice(m[1]) : null;
  }

  function bestPriceIn(container, selector, allowHeuristic = true, opts = {}) {
    if (selector) {
      let els = [];
      try {
        els = container.querySelectorAll(selector);
      } catch (e) {}
      const vals = [];
      for (const el of els) {
        if (opts.skipRec && inRec(el, opts.stopAt)) continue;
        if (isStruck(el) || isInstallment(el)) continue;
        let v = parsePrice(el.getAttribute("content") || el.textContent);
        if (v && opts.pix) {
          const px = pixNear(el);
          if (px && px < v) v = px;
        }
        if (v) {
          vals.push(v);
          if (!opts.min) break; // o primeiro elemento válido do seletor é o preço
        }
      }
      const ok = dropInstallments(vals, container);
      if (ok.length) return opts.min ? Math.min(...ok) : ok[0];
    }
    if (!allowHeuristic) return null;
    const vals = [];
    for (const el of priceElements(container)) {
      if (isStruck(el) || isInstallment(el)) continue;
      const v = parsePrice(el.textContent);
      if (v) vals.push(v);
    }
    const ok = dropInstallments(vals, container);
    return ok.length ? Math.min(...ok) : null;
  }

  function q(el, sel) {
    if (!sel) return null;
    try {
      return el.querySelector(sel);
    } catch (e) {
      return null;
    }
  }

  function textOf(el, sel) {
    const t = q(el, sel);
    return t ? clean(t.getAttribute("title") || t.textContent) : "";
  }

  function itemKey(url, recipe) {
    if (!url) return null;
    const asin = url.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    if (asin) return "asin:" + asin[1].toUpperCase();
    const mlb = url.match(/MLB-?(\d{6,})/i);
    if (mlb) return "mlb:" + mlb[1];
    try {
      const u = new URL(url);
      return (u.host.replace(/^www\./, "") + u.pathname).toLowerCase().replace(/\/$/, "");
    } catch (e) {
      return url;
    }
  }

  function pickLink(card, recipe, base, title) {
    let a = q(card, recipe && recipe.link);
    if (!a) {
      const anchors = [...card.querySelectorAll("a[href]")].filter((x) => {
        const h = x.getAttribute("href") || "";
        return h && !h.startsWith("#") && !/^javascript:/i.test(h);
      });
      const t = clean(title).toLowerCase();
      a =
        anchors.find((x) => t && clean(x.getAttribute("title") || x.getAttribute("aria-label") || x.textContent).toLowerCase().includes(t)) ||
        anchors.find((x) => x.querySelector("img")) ||
        anchors.sort((x, y) => clean(y.textContent).length - clean(x.textContent).length)[0];
      if (!a && card.tagName === "A") a = card;
      if (!a && card.closest) a = card.closest("a[href]");
    }
    return a ? absUrl(a.getAttribute("href"), base) : null;
  }

  function pickImg(card, recipe, base) {
    const img = q(card, recipe && recipe.img) || card.querySelector("img");
    if (!img) return null;
    const src = img.getAttribute("src") || img.getAttribute("data-src") || img.getAttribute("data-lazy") || "";
    if (!src || src.startsWith("data:")) {
      const ss = img.getAttribute("srcset") || img.getAttribute("data-srcset") || "";
      const first = ss.split(",")[0].trim().split(" ")[0];
      return first ? absUrl(first, base) : null;
    }
    return absUrl(src, base);
  }

  function pickTitle(card, recipe) {
    let t = textOf(card, recipe && recipe.title);
    if (t) return t;
    const h = card.querySelector("h1,h2,h3,h4,[class*='title' i],[class*='name' i],[class*='nome' i],[class*='titulo' i]");
    if (h && clean(h.textContent).length > 1) return clean(h.textContent);
    let best = "";
    for (const a of card.querySelectorAll("a")) {
      const s = clean(a.getAttribute("title") || a.textContent);
      if (s.length > best.length && !PRICE_RE.test(s)) best = s;
    }
    if (best) return best;
    const img = card.querySelector("img[alt]");
    return img ? clean(img.getAttribute("alt")) : "";
  }

  function buildItem(card, recipe, base) {
    const title = pickTitle(card, recipe).slice(0, 160);
    const url = pickLink(card, recipe, base, title);
    let price = recipe && recipe.pix ? pixPrice(card) : null;
    if (!price) price = bestPriceIn(card, recipe && recipe.price, !(recipe && recipe.strict && (recipe.price || recipe.pix)));
    if (!url || !title) return null;
    // cartão que diz "esgotado", "indisponível" ou "consultar lojas" não tem preço de venda online
    const ctext = clean(card.textContent);
    const soldOut = unavailableText(ctext) || /consultar lojas|consulte disponibilidade/i.test(ctext);
    if (soldOut && !/\bem estoque\b/i.test(ctext)) price = null;
    let key = itemKey(url, recipe);
    const asin = card.getAttribute && card.getAttribute("data-asin");
    if (asin) key = "asin:" + asin.toUpperCase();
    const extraTxt = textOf(card, recipe && recipe.extra);
    return {
      used: usedFrom(title, extraTxt + " " + (recipe && recipe.condition ? textOf(card, recipe.condition) : "")),
      title,
      author: textOf(card, recipe && recipe.author).replace(/^(AUTOR\(A\):|por)\s*/i, "").slice(0, 120),
      extra: textOf(card, recipe && recipe.extra).slice(0, 120),
      price,
      url,
      img: pickImg(card, recipe, base),
      key,
      text: clean(card.textContent).slice(0, 600),
    };
  }

  function genericCards(doc) {
    const root = doc.querySelector("main") || doc.body;
    if (!root) return [];
    const cards = new Set();
    for (const pe of priceElements(root)) {
      if (pe.closest("header,nav,footer")) continue;
      let c = pe;
      for (let i = 0; i < 9 && c && c !== root; i++) {
        if (c.querySelector && c.querySelector("img") && (c.tagName === "A" || c.querySelector("a[href]"))) break;
        c = c.parentElement;
      }
      if (!c || c === root || c === doc.body) continue;
      if (clean(c.textContent).length > 1500) continue;
      cards.add(c);
    }
    // mantém só os cartões mais internos
    const list = [...cards];
    return list.filter((c) => !list.some((o) => o !== c && c.contains(o)));
  }

  function search(doc, recipe, base) {
    base = base || (doc.location && doc.location.href) || "";
    let cards = [];
    if (recipe && recipe.card) {
      try {
        cards = [...doc.querySelectorAll(recipe.card)];
      } catch (e) {}
    }
    let usedGeneric = false;
    if (!cards.length) {
      cards = genericCards(doc);
      usedGeneric = true;
    }
    const seen = new Set();
    const items = [];
    for (const c of cards) {
      const it = buildItem(c, usedGeneric ? null : recipe, base);
      if (!it || seen.has(it.key)) continue;
      seen.add(it.key);
      items.push(it);
      if (items.length >= 40) break;
    }
    return items;
  }

  // Dados estruturados (JSON-LD): só o Product/Book cujo nome bate com o livro esperado.
  // Devolve {price, out} — out = a loja declara que está esgotado.
  function jsonLdInfo(doc, expectTitle) {
    const prices = [];
    let out = false, seenOffer = false;
    const offersOf = (node) => {
      const offs = [].concat(node.offers || []);
      for (const o of offs) {
        if (!o || typeof o !== "object") continue;
        seenOffer = true;
        const avail = String(o.availability || "");
        if (/OutOfStock|Discontinued|SoldOut/i.test(avail)) {
          out = true;
          continue;
        }
        const p = parsePrice(o.lowPrice ?? o.price);
        if (p) prices.push(p);
        if (o.offers) offersOf(o);
      }
    };
    const visit = (o, depth) => {
      if (!o || typeof o !== "object" || depth > 6) return;
      if (Array.isArray(o)) return o.forEach((x) => visit(x, depth + 1));
      const type = [].concat(o["@type"] || []).join(",");
      if (/Product|Book/i.test(type) && (!expectTitle || titleHit(o.name || "", expectTitle) >= 0.6)) offersOf(o);
      for (const k of ["@graph", "mainEntity", "itemOffered", "workExample"]) if (o[k]) visit(o[k], depth + 1);
    };
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        visit(JSON.parse(s.textContent), 0);
      } catch (e) {}
    }
    return { price: prices.length ? Math.min(...prices) : null, out: out && !prices.length, seenOffer };
  }

  // Bloco principal do produto: o recipiente em volta do título (h1) e do preço,
  // sem subir até a página inteira (onde ficam as vitrines).
  function mainArea(doc, recipe) {
    if (recipe && recipe.productArea) {
      const a = q(doc, recipe.productArea);
      if (a) return a;
    }
    const h = q(doc, "#productTitle") || q(doc, "h1");
    if (!h) return null;
    let area = h.parentElement;
    for (let p = area, i = 0; p && i < 7 && p.tagName !== "BODY" && p.tagName !== "MAIN"; i++, p = p.parentElement) {
      if (clean(p.textContent).length > 12000) break;
      area = p;
    }
    return area;
  }

  // Lê o preço na página de um produto.
  // recipe.expect = {title, author}: o livro que deveria estar nessa página.
  // Devolve {price, title, how, unavailable, mismatch}. Sem certeza, price = null.
  function product(doc, recipe, url) {
    const expect = (recipe && recipe.expect) || null;
    const ogt = q(doc, 'meta[property="og:title"]');
    const title = clean((q(doc, "#productTitle") || q(doc, "h1") || {}).textContent || (ogt && ogt.getAttribute("content")) || doc.title || "").slice(0, 160);
    const res = (price, how, extra) => Object.assign({ price: price || null, title, how }, extra || {});

    // 1) a página é mesmo desse livro? (redirecionou para a busca, para a home, para outro produto…)
    if (expect && expect.title) {
      const pageTitle = title + " " + ((ogt && ogt.getAttribute("content")) || "") + " " + (doc.title || "");
      if (titleHit(pageTitle, expect.title) < 0.6) return res(null, "outra página", { mismatch: true });
    }

    const area = mainArea(doc, recipe);
    const areaText = textWithoutRec(area || doc.body);
    const ld = jsonLdInfo(doc, expect && expect.title ? expect.title : title);

    // 2) livro esgotado / indisponível: nunca devolve preço (nem de sugestão)
    if (ld.out || unavailableText(areaText)) return res(null, "indisponível", { unavailable: true });

    const scope = area || doc;
    const opts = { skipRec: true, stopAt: null, pix: recipe && recipe.pix, min: recipe && recipe.productMin };
    // novo ou usado: rótulo da loja ("Usado | 5 vendidos", "Condição: usado")
    let used = null;
    if (recipe && recipe.productCondition) {
      const lab = q(doc, recipe.productCondition);
      if (lab) used = usedFrom(clean(lab.textContent), "");
    }
    if (used === null && /condi[cç][aã]o\s*:?\s*(usad|seminov)|estado\s*:?\s*usad/i.test(areaText)) used = true;
    // abas "usados a partir de R$ X" / "novos a partir de R$ Y": vale a mais barata, e diz se é usado
    if (recipe && recipe.productConditions) {
      let tabs = [];
      try {
        tabs = [...doc.querySelectorAll(recipe.productConditions)];
      } catch (e) {}
      const opts2 = tabs
        .map((t) => ({ p: parsePrice(clean(t.textContent).replace(/\u00a0/g, " ")), u: USED_RE.test(t.textContent) ? true : NEW_RE.test(t.textContent) ? false : null }))
        .filter((o) => o.p);
      if (opts2.length) {
        opts2.sort((a, b) => a.p - b.p);
        return res(opts2[0].p, "loja", { used: opts2[0].u });
      }
    }

    // 3) campo de preço da loja, só no bloco principal e fora das vitrines
    if (recipe && recipe.productPrice) {
      const v = bestPriceIn(scope, recipe.productPrice, false, opts) || (area ? bestPriceIn(doc, recipe.productPrice, false, opts) : null);
      if (v) return res(v, "loja", { used });
    }
    // 4) dados estruturados do produto certo
    if (ld.price) return res(ld.price, "dados", { used });
    // 5) metadados do cabeçalho da página (não os que ficam espalhados nas vitrines)
    const meta = doc.querySelector('head meta[property="product:price:amount"], head meta[property="og:price:amount"]');
    if (meta) {
      const p = parsePrice(meta.getAttribute("content"));
      if (p) return res(p, "meta");
    }
    const ip = scope.querySelector ? scope.querySelector('[itemprop="price"]') : null;
    if (ip && !inRec(ip)) {
      const p = parsePrice(ip.getAttribute("content") || ip.textContent);
      if (p) return res(p, "meta");
    }
    // Lojas com receita fixa não usam o "maior destaque": se o campo de preço sumiu,
    // é melhor ficar sem preço do que pegar o preço de outro livro da vitrine.
    if (recipe && recipe.strict) return res(null, "sem preço");
    // 6) último recurso (lojas adicionadas pela pessoa): o preço em destaque DENTRO do bloco do produto
    if (!area) return res(null, "sem preço");
    const view = doc.defaultView;
    let best = null;
    for (const el of priceElements(area)) {
      if (inRec(el, area.parentElement) || isStruck(el) || isInstallment(el)) continue;
      // faixas de frete e cupom ("frete grátis a partir de R$ 99")
      const around = clean((el.parentElement || el).textContent).toLowerCase();
      if (/frete|cupom/.test(around) && around.length < 140) continue;
      const p = parsePrice(el.textContent);
      if (!p) continue;
      let size = 0;
      if (view && view.getComputedStyle) {
        try {
          size = parseFloat(view.getComputedStyle(el).fontSize) || 0;
        } catch (e) {}
      }
      if (installmentValues(el.parentElement || el).some((i) => i.v && Math.abs(i.v - p) < 0.011)) continue;
      if (!best || size > best.size) best = { p, size };
      if (!view) break; // sem estilos: fica com o primeiro
    }
    return res(best ? best.p : null, "destaque", { used });
  }

  function looksBlocked(doc) {
    const t = clean((doc.body && doc.body.innerText) || (doc.body && doc.body.textContent) || "").slice(0, 3000).toLowerCase();
    const title = (doc.title || "").toLowerCase();
    return (
      /captcha|robot|robô|não é possível acessar|access denied|acesso negado/.test(title + " " + t.slice(0, 600)) ||
      /para continuar, acesse|account-verification|verifique que você é humano|are you a human/.test(t)
    );
  }

  globalThis.RadarExtract = { search, product, parsePrice, itemKey, looksBlocked, isInstallment, dropInstallments, unavailableText, inRec, titleHit, words, norm };
})();
