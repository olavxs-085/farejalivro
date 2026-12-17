// Testes do rastreio de ofertas (engine.js) com lojas simuladas.
const { JSDOM } = require("jsdom");
const fs = require("fs");
const EXT = process.argv[2] || require("path").join(__dirname, "../extension/");

// chrome.storage simulado
const mem = {};
globalThis.chrome = {
  storage: { local: {
    async get(k) { const ks = Array.isArray(k) ? k : [k]; const o = {}; for (const x of ks) if (x in mem) o[x] = JSON.parse(JSON.stringify(mem[x])); return o; },
    async set(o) { for (const [k, v] of Object.entries(o)) mem[k] = JSON.parse(JSON.stringify(v)); },
  } },
};
// páginas simuladas
const PAGES = {};
globalThis.fetch = async (url) => {
  const html = PAGES[url];
  return { ok: html != null, status: html != null ? 200 : 404, url, text: async () => html || "" };
};
eval(fs.readFileSync(EXT + "extractor.js", "utf8"));
eval(fs.readFileSync(EXT + "stores.js", "utf8"));
eval(fs.readFileSync(EXT + "engine.js", "utf8"));
const X = globalThis.RadarExtract, E = globalThis.RadarEngine;
const parse = async (html, mode, recipe, url) => {
  const doc = new JSDOM(html, { url }).window.document;
  return { blocked: X.looksBlocked(doc), data: mode === "search" ? X.search(doc, recipe, url) : X.product(doc, recipe, url) };
};

let fail = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log((ok ? "ok   " : "FALHA") + "  " + name + ": " + JSON.stringify(got) + (ok ? "" : "  (esperado " + JSON.stringify(want) + ")"));
};

(async () => {
  console.log("\n== Mesma edição? ==");
  const book = { title: "Torto Arado", author: "Itamar Vieira Junior" };
  const ref = E.makeRef({ title: "TORTO ARADO", author: "Itamar Vieira Junior", extra: "LIVRO" });
  const c = (title, author = "", extra = "") => ({ title, author, extra, text: title + " " + author });
  const same = (t, a, x) => E.sameEdition(c(t, a, x), ref, book);
  eq("'Torto Arado' (outro anúncio)", same("Torto Arado", "Itamar Vieira Junior"), true);
  eq("'Livro Torto Arado'", same("Livro Torto Arado", "Itamar Vieira Junior"), true);
  eq("'Torto Arado - Itamar Vieira Junior - Novo Lacrado' (sem campo de autor)", same("Torto Arado - Itamar Vieira Junior - Novo Lacrado"), true);
  eq("'Torto arado | Capa comum'", same("Torto arado | Capa comum", "Itamar Vieira Junior"), true);
  eq("Edição comemorativa NÃO", same("TORTO ARADO: EDIÇAO COMEMORATIVA", "Itamar Vieira Junior"), false);
  eq("Romance em quadrinhos vol. 01 NÃO", same("TORTO ARADO: ROMANCE EM QUADRINHOS - VOL. 01", "Vários"), false);
  eq("'Torto arado em dez dobras' NÃO (outro livro)", same("Torto arado em dez dobras", "Pinto, Francisco"), false);
  eq("'Torto arado em dez dobras' sem autor no cartão NÃO", same("Torto arado em dez dobras"), false);
  eq("Box com 3 livros NÃO", same("Torto Arado (Box com 3 livros)", "Itamar Vieira Junior"), false);
  eq("eBook Kindle NÃO", same("Torto Arado eBook Kindle", "Itamar Vieira Junior"), false);
  eq("Autor diferente no cartão NÃO", same("Torto Arado", "Fulano de Tal"), false);
  const bD = { title: "Duna", author: "Frank Herbert" };
  const rD = E.makeRef({ title: "Duna: livro 1", author: "Frank Herbert" });
  eq("Duna: 'O Messias de Duna' NÃO", E.sameEdition(c("O Messias de Duna", "Frank Herbert"), rD, bD), false);
  eq("Duna: 'Duna - Livro 1' sim", E.sameEdition(c("Duna - Livro 1", "Frank Herbert"), rD, bD), true);
  eq("Duna: 'Duna: livro 2' NÃO", E.sameEdition(c("Duna: livro 2", "Frank Herbert"), rD, bD), false);
  const rC = E.makeRef({ title: "Torto Arado: Edição Comemorativa", author: "Itamar Vieira Junior" });
  eq("Marcou a comemorativa: a comum NÃO entra", E.sameEdition(c("Torto Arado", "Itamar Vieira Junior"), rC, book), false);

  console.log("\n== Conferência diária: rastreio em vez de página fixa ==");
  const estante = S("estante");
  // busca da Estante com várias ofertas da mesma edição + um livro parecido
  const card = (href, t, a, p) => `<div class="product-item"><a class="product-item__link" href="${href}"><img class="product-item__image" src="x.jpg"></a>
    <h2 class="product-item__name">${t}</h2><p class="product-item__author">${a}</p><p data-auto="price">R$ ${p}</p></div>`;
  const searchUrl = E.buildSearchUrl(estante, book.title, book.author);
  PAGES[searchUrl] = `<main>${card("/livro/a", "Torto Arado", "Itamar Vieira Junior", "57,90")}${card("/livro/b", "Livro Torto Arado", "Itamar Vieira Junior", "35,00")}
    ${card("/livro/c", "Torto arado em dez dobras", "Francisco Neto Pereira Pinto", "12,00")}${card("/livro/d", "Torto Arado: Edição Comemorativa", "Itamar Vieira Junior", "29,00")}</main>`;
  // a página do anúncio que a pessoa marcou: esgotado, com sugestões
  const pinned = "https://www.estantevirtual.com.br/livro/marcado";
  PAGES[pinned] = `<html><body><main><h1>Torto Arado</h1><p>Nenhum exemplar disponível</p><section><h2>Quem viu também</h2><span class="book-copy__price__sale-price">R$ 9,90</span></section></main></body></html>`;
  mem.books = [{ id: "b1", title: book.title, author: book.author, items: [
    { storeId: "estante", storeName: "Estante Virtual", key: "estantevirtual.com.br/livro/marcado", url: pinned, title: "Torto Arado", extra: "", history: [{ d: "2026-12-10", p: 61 }], lastPrice: 61, lastOk: "2026-12-10" },
  ] }];
  mem.stores = [{ id: "estante", enabled: true, builtin: true }];
  mem.meta = {};
  await E.runCheck(parse);
  let it = mem.books[0].items[0];
  eq("Pegou a oferta mais barata da mesma edição (não a comemorativa de 29 nem o outro livro de 12)", it.lastPrice, 35);
  eq("Contou as ofertas da edição", it.offers, 2);
  eq("Link aponta para a oferta mais barata", it.offerUrl, "https://www.estantevirtual.com.br/livro/b");
  eq("Ganhou a referência da edição (livros antigos migram sozinhos)", !!it.ref && it.track, "edicao");

  console.log("\n== Livro sumiu da loja ==");
  PAGES[searchUrl] = `<main>${card("/livro/c", "Torto arado em dez dobras", "Francisco Neto Pereira Pinto", "12,00")}</main>`;
  it.offerUrl = pinned;
  await E.runCheck(parse);
  it = mem.books[0].items[0];
  eq("Não grava preço de sugestão nem de outro livro", it.history.map((h) => h.p).includes(12) || it.history.map((h) => h.p).includes(9.9), false);
  eq("Marcado como sem oferta", !!it.unavailable, true);
  eq("Não conta como 'mais barato agora'", E.currentBest(mem.books[0]), null);

  console.log("\n== Loja 'confirm' (Leitura): confere as ofertas na página ==");
  const leitura = { ...S("leitura"), render: false };
  const lUrl = (p) => "https://leitura.com.br/produto/" + p;
  const lCard = (slug, t, pix) => `<article data-testid="leitura-product-card"><a href="/produto/${slug}"><img src="a.jpg"></a><h3>${t}</h3><p class="line-clamp-1">Itamar Vieira Junior</p><p>em estoque</p><p>A partir de R$ 70,00</p><p>ou R$ ${pix} no PIX</p></article>`;
  const lProd = (t, price, pix, off) => `<html><body><main><div class="grid gap-8"><div><h1>${t}</h1></div><div class="space-y-1.5">${off ? "<p>Produto Indisponível</p>" : `<div><span data-testid="product-price">R$ ${price}</span></div><p>ou R$ ${pix} no PIX</p>`}</div></div></main></body></html>`;
  const found = [
    { title: "Torto arado", author: "Itamar Vieira Junior", price: 40, url: lUrl("x1"), key: "l1", text: "Torto arado" },
    { title: "Torto arado", author: "Itamar Vieira Junior", price: 60, url: lUrl("x2"), key: "l2", text: "Torto arado" },
  ];
  PAGES[lUrl("x1")] = lProd("Torto arado", "", "", true); // a busca diz 40, mas a página diz indisponível
  PAGES[lUrl("x2")] = lProd("Torto arado", "69,68", "66,20");
  const itemL = { storeId: "leitura", key: "l2", url: lUrl("x2"), title: "Torto arado", ref: E.makeRef({ title: "Torto arado", author: "Itamar Vieira Junior" }), track: "edicao", history: [] };
  const r = await E.bestOffer(leitura, itemL, { ...book, items: [itemL] }, found, parse);
  eq("Busca dizia R$ 40, mas a página está indisponível: vale a outra oferta, conferida", r.best && r.best.price, 66.2);

  console.log("\n== Novo ou usado na conferência ==");
  // cartão agrupado da Estante ("novos e usados"): a página do livro diz qual é o mais barato
  const pg = "https://www.estantevirtual.com.br/livro/grupo";
  PAGES[pg] = `<html><body><main><h1>Torto arado</h1><div class="product__buybox__content"><div class="conditions__tabs__item">usados A partir de R$ 34,20 + Frete</div><div class="conditions__tabs__item">novos A partir de R$ 40,00 + Frete</div></div></main></body></html>`;
  const itE = { storeId: "estante", key: "e1", url: pg, title: "Torto arado", ref: E.makeRef({ title: "Torto arado", author: "Itamar Vieira Junior" }), track: "edicao", history: [] };
  const fE = [{ title: "Torto arado", author: "Itamar Vieira Junior", price: 35, url: pg, key: "e1", text: "Torto arado 57 novos 42 usados", used: null }];
  const rE = await E.bestOffer(estante, itE, { ...book, items: [itE] }, fE, parse);
  eq("Estante: oferta agrupada conferida na página → R$ 34,20 usado", [rE.best && rE.best.price, rE.best && rE.best.used], [34.2, true]);
  const fU = [{ title: "Torto arado", author: "Itamar Vieira Junior", price: 29.9, url: pg + "x", key: "e2", text: "1 usado", used: true },
              { title: "Torto arado", author: "Itamar Vieira Junior", price: 45, url: pg + "y", key: "e3", text: "3 novos", used: false }];
  const rU = await E.bestOffer(estante, itE, { ...book, items: [itE] }, fU, parse);
  eq("Novos e usados entram juntos; a mais barata é usada", [rU.best && rU.best.price, rU.best && rU.best.used, rU.offers], [29.9, true, 2]);

  console.log(fail ? `\n${fail} de ${total} FALHARAM` : `\n${total} testes, tudo certo`);
  process.exit(fail ? 1 : 0);
})();
function S(id) { return { ...globalThis.RADAR_BUILTIN_STORES.find((s) => s.id === id) }; }
