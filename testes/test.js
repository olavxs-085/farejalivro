// FarejaLivro 1.6.1 — testes do leitor de preços e do rastreio de ofertas.
// Estruturas copiadas das lojas (Leitura, Travessa e Estante conferidas ao vivo em 17/12/2026;
// Amazon, Magalu e Mercado Livre bloqueiam o navegador de teste e seguem a estrutura conhecida).
const { JSDOM } = require("jsdom");
const fs = require("fs");
const EXT = process.argv[2] || require("path").join(__dirname, "../extension/");
eval(fs.readFileSync(EXT + "extractor.js", "utf8"));
eval(fs.readFileSync(EXT + "stores.js", "utf8"));
const X = globalThis.RadarExtract;
const S = Object.fromEntries(globalThis.RADAR_BUILTIN_STORES.map((s) => [s.id, s]));
let fail = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log((ok ? "ok   " : "FALHA") + "  " + name + ": " + JSON.stringify(got) + (ok ? "" : "  (esperado " + JSON.stringify(want) + ")"));
};
const doc = (html, url) => new JSDOM(html, { url: url || "https://loja.test/" }).window.document;
const rec = (store, expect) => ({ ...S[store].recipe, expect });
const TA = { title: "Torto Arado", author: "Itamar Vieira Junior" };

console.log("\n== Página do produto: livro à venda ==");
// Leitura (dez/2026): preço do site + "ou R$ X no PIX"; lojas físicas com price-pair; vitrine "Produtos Relacionados"
const leituraRel = `<section class="mt-14"><h2>Produtos Relacionados</h2><div class="grid grid-cols-2">
  <article data-testid="leitura-product-card"><h3>Coração sem medo</h3><p>R$ 89,90</p><p>A partir de R$ 67,43</p><p>ou R$ 64,06 no PIX</p></article>
  <article data-testid="leitura-product-card"><h3>Doramar ou a odisseia</h3><p>A partir de R$ 54,90</p><p>ou R$ 52,15 no PIX</p></article></div></section>`;
const leituraOk = doc(`<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":["Book","Product"],"name":"Torto arado","offers":{"@type":"Offer","price":"69.68","availability":"https://schema.org/InStock"}}</script></head>
<body><div class="hl-announcement"><span data-testid="leitura-utility-shipping">FRETE GRATIS A PARTIR DE R$ 99,00</span></div>
<main><div class="container-page"><div class="grid gap-8"><div><h1>Torto arado</h1><p>Itamar Vieira Junior</p></div>
<div class="space-y-5"><div class="space-y-1.5"><div class="flex items-baseline"><span data-testid="product-price">R$ 69,68</span></div>
<div class="flex items-center"><span class="text-sm text-muted-foreground line-through">R$ 89,90</span></div><p class="text-sm font-medium">ou R$ 66,20 no PIX</p></div>
<div class="rounded-md border"><button><span data-testid="loja-cabecalho"><div data-testid="price-pair"><p data-testid="price-pair-cartao"><span>R$ 73,07</span></p><p data-testid="price-pair-pix">ou R$ 69,42 no Pix à vista</p></div></span></button></div></div></div>
${leituraRel}</div></main></body></html>`, "https://leitura.com.br/produto/torto-arado-itamar-vieira-junior-9786580309313");
eq("Leitura: preço no Pix do site (não o das lojas físicas nem das sugestões)", X.product(leituraOk, rec("leitura", TA)).price, 66.2);

// Travessa: #litPreco + carrossel "Mais vendidos" com ids terminando em litPreco e itemprop
const travCarousel = `<div id="boxMaisVendidos" class="productCarousel slick-initialized"><div class="slick-list"><div class="slick-track">
  <div class="productBox slick-slide"><span id="0_wctArtigoMaisVendidosFull1_litPrecoOri" class="de">de: R$ 84,90</span><span id="tl00_wctArtigoMaisVendidosFull1_litPreco" class="price" itemprop="price" content="75.56">por: R$ 75,56</span></div>
  <div class="productBox slick-slide"><span id="tl01_wctArtigoMaisVendidosFull1_litPreco" class="price" itemprop="price" content="19.90">R$ 19,90</span></div></div></div></div>`;
const travOk = doc(`<html><body><form id="form1"><div class="page singleProduct"><div class="main"><div class="tw-produto__info"><h1>título : Torto arado</h1>
<div id="divPrecos" class="valor"><span id="litPrecoOri" class="valorOriginal">R$ 89,90</span><strong id="litPreco">R$ 80,01</strong></div></div></div>${travCarousel}</div></form></body></html>`, "https://www.travessa.com.br/torto-arado/artigo/1");
eq("Travessa: #litPreco, ignorando o carrossel", X.product(travOk, rec("travessa", TA)).price, 80.01);

// Estante Virtual: vários exemplares da mesma edição → o menor
const estOk = doc(`<html><body><main><div class="product"><h1>Torto arado</h1><div class="product__buybox__content">
<div class="book-copy book-copy--buy-box"><span class="book-copy__price__sale-price"><b>R$ 40,00</b></span></div>
<div class="book-copy book-copy--buy-box"><span class="book-copy__price__sale-price"><b>R$ 35,00</b></span></div></div>
<div class="book-copy-content"><span class="book-copy__price__sale-price"><b>R$ 38,00</b></span></div></div></main></body></html>`, "https://www.estantevirtual.com.br/livro/torto-arado-00Z-9950-000-BK");
eq("Estante: menor exemplar da edição", X.product(estOk, rec("estante", TA)).price, 35);

// Magalu: carrossel de sugestões ANTES do preço principal, mesmo data-testid
const magaluOk = doc(`<html><body><main>
<section data-testid="mod-recommendation"><h2>Quem viu, viu também</h2><div data-testid="product-card-container"><p data-testid="price-value">R$ 19,90</p></div></section>
<div data-testid="mod-productdetails"><h1 data-testid="heading-product-title">Livro - Torto Arado - Itamar Vieira Junior</h1>
<div data-testid="mod-productprice"><p data-testid="price-original">R$ 89,90</p><p data-testid="price-value">R$ 54,90</p><p data-testid="installment">ou 3x de R$ 18,30 sem juros</p></div></div>
</main></body></html>`, "https://www.magazineluiza.com.br/livro-torto-arado/p/abc/");
eq("Magalu: preço principal, não o do carrossel", X.product(magaluOk, rec("magalu", TA)).price, 54.9);

// Amazon: preço no #ppd; carrossel de patrocinados com a-price
const amzCarousel = `<div class="a-carousel-container"><div class="a-carousel" data-a-carousel-options="{}"><ol class="a-carousel"><li><span class="a-price"><span class="a-offscreen">R$ 9,90</span></span></li></ol></div></div>`;
const amzOk = doc(`<html><body><div id="dp-container">${amzCarousel}<div id="ppd"><div id="centerCol"><span id="productTitle">Torto arado</span>
<div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">R$ 62,40</span></span></div></div>
<div id="rightCol"><div id="availability"><span>Em estoque</span></div></div></div></div></body></html>`, "https://www.amazon.com.br/dp/6580309318");
eq("Amazon: preço do produto", X.product(amzOk, rec("amazon", TA)).price, 62.4);

console.log("\n== Página do produto: livro esgotado ou fora do site (nunca pode dar preço) ==");
const leituraOff = doc(`<html><body><div class="hl-announcement"><span>FRETE GRATIS A PARTIR DE R$ 99,00</span></div><main><div class="container-page">
<div class="grid gap-8"><div><h1>Torto arado em dez dobras</h1><p>Autor: Francisco Neto Pereira Pinto</p></div>
<div><p>Informe seu CEP</p><p>Produto Indisponível</p><p>Temporariamente fora de estoque.</p><button>AVISE-ME QUANDO DISPONÍVEL</button></div></div>${leituraRel}</div></main></body></html>`, "https://leitura.com.br/produto/x");
const lo = X.product(leituraOff, rec("leitura", { title: "Torto arado em dez dobras" }));
eq("Leitura indisponível: sem preço", lo.price, null);
eq("Leitura indisponível: marcado como indisponível", lo.unavailable, true);

const travOff = doc(`<html><body><form id="form1"><div class="page singleProduct"><div class="main"><div class="tw-produto__info"><h1>título : Torto arado</h1>
<div id="divPrecos" class="valor"><p>Produto indisponível no momento</p><a>Avise-me quando chegar</a></div></div></div>${travCarousel}</div></form></body></html>`);
const to = X.product(travOff, rec("travessa", TA));
eq("Travessa indisponível: não pega o carrossel (nem pelo itemprop)", [to.price, to.unavailable], [null, true]);

const travSemPreco = doc(`<html><body><div class="main"><h1>Torto arado</h1><div id="divPrecos" class="valor"></div></div>${travCarousel}</body></html>`);
eq("Travessa sem o campo de preço e sem aviso: continua sem preço", X.product(travSemPreco, rec("travessa", TA)).price, null);

const magaluOff = doc(`<html><body><main><div data-testid="mod-productdetails"><h1>Livro - Torto Arado - Itamar Vieira Junior</h1>
<div data-testid="mod-unavailable"><p>Produto indisponível</p><button>Avise-me quando chegar</button></div></div>
<section data-testid="mod-recommendation"><h2>Quem viu, viu também</h2><div data-testid="product-card-container"><p data-testid="price-value">R$ 19,90</p></div>
<div data-testid="product-card-container"><p data-testid="price-value">R$ 34,90</p></div></section></main></body></html>`);
eq("Magalu indisponível: não pega 'Quem viu, viu também'", X.product(magaluOff, rec("magalu", TA)).price, null);

const magaluOff2 = doc(`<html><body><main><div><h1>Livro - Torto Arado - Itamar Vieira Junior</h1><p>Ops! Esse produto está esgotado.</p></div>
<div><h2>Produtos similares</h2><div><p data-testid="price-value">R$ 22,00</p></div></div></main></body></html>`);
eq("Magalu esgotado, vitrine sem classe (só o título 'Produtos similares')", X.product(magaluOff2, rec("magalu", TA)).price, null);

const amzOff = doc(`<html><body><div id="dp-container"><div id="ppd"><div id="centerCol"><span id="productTitle">Torto arado</span></div>
<div id="rightCol"><div id="availability"><span>Atualmente indisponível.</span><span>Não sabemos quando ou se este item estará disponível novamente.</span></div></div></div>
<div id="sims-consolidated-1_feature_div"><h2>Produtos relacionados a este item</h2>${amzCarousel}</div></div></body></html>`);
eq("Amazon 'Atualmente indisponível': sem preço", X.product(amzOff, rec("amazon", TA)).price, null);

const mlOff = doc(`<html><body><main><div class="ui-pdp-container__row"><h1 class="ui-pdp-title">Livro Torto Arado - Itamar Vieira Junior</h1>
<div class="ui-pdp-message"><p>Publicação pausada</p><p>O vendedor pausou a venda deste produto.</p></div></div>
<section class="ui-recommendations"><h2>Quem viu este produto também comprou</h2><div class="ui-pdp-price__second-line"><span class="andes-money-amount">R$ 29,90</span></div></section></main></body></html>`);
eq("Mercado Livre 'Publicação pausada': sem preço", X.product(mlOff, rec("mercadolivre", TA)).price, null);

const ldOut = doc(`<html><head><script type="application/ld+json">{"@type":"Product","name":"Torto Arado","offers":{"@type":"Offer","price":"59.90","availability":"https://schema.org/OutOfStock"}}</script></head>
<body><main><h1>Torto Arado</h1><div class="related-products"><span class="price">R$ 15,00</span></div></main></body></html>`);
eq("Dados da loja dizem OutOfStock: sem preço", X.product(ldOut, { strict: false, expect: TA }).price, null);

console.log("\n== Página que não é do livro ==");
const outra = doc(`<html><body><main><h1>Mais vendidos da semana</h1><div><span class="price">R$ 29,90</span></div></main></body></html>`);
const ou = X.product(outra, rec("amazon", TA));
eq("Redirecionou para outra página: sem preço", [ou.price, ou.mismatch], [null, true]);

console.log("\n== Loja adicionada pela pessoa (sem receita) ==");
const genOk = doc(`<html><body><div class="topbar">Frete grátis a partir de R$ 99,00</div><main><div class="product"><h1>Torto Arado</h1>
<div class="buy"><span class="price" style="font-size:28px">R$ 58,90</span><span>ou 3x de R$ 19,63</span></div></div>
<section><h2>Você também pode gostar</h2><div class="grid"><div><a href="/a">Outro</a><span style="font-size:40px">R$ 12,00</span></div></div></section></main></body></html>`);
eq("Sem receita: preço do produto (não o frete nem a sugestão)", X.product(genOk, { expect: TA }).price, 58.9);
const genOff = doc(`<html><body><main><div class="product"><h1>Torto Arado</h1><div class="buy"><b>Esgotado</b> <button>Avise-me</button></div></div>
<section><h2>Você também pode gostar</h2><div class="grid"><div><a href="/a">Outro</a><span>R$ 12,00</span></div></div></section></main></body></html>`);
eq("Sem receita, esgotado: sem preço", X.product(genOff, { expect: TA }).price, null);

console.log("\n== Busca ==");
const leituraBusca = doc(`<main>
<article data-testid="leitura-product-card"><a href="/produto/torto-arado-itamar-vieira-junior-9786580309313"><img src="a.jpg"></a><h3>Torto arado</h3><p class="line-clamp-1">Itamar Vieira Junior</p><p>88 lojas</p><p>em estoque</p><p>R$ 89,90</p><p>A partir de R$ 69,68</p><p>ou R$ 66,20 no PIX</p><button>Comprar</button></article>
<article data-testid="leitura-product-card"><a href="/produto/torto-arado-em-dez-dobras-9788575916957"><img src="b.jpg"></a><h3>Torto arado em dez dobras</h3><p class="line-clamp-1">Pinto, Francisco</p><button>Consultar lojas</button></article>
</main>`, "https://leitura.com.br/catalogo?q=torto%20arado");
const lb = X.search(leituraBusca, S.leitura.recipe, "https://leitura.com.br/catalogo?q=torto%20arado");
eq("Leitura busca (site novo): preço no Pix", lb[0] && lb[0].price, 66.2);
eq("Leitura busca: 'Consultar lojas' não tem preço", lb[1] && lb[1].price, null);

// parcelas (da 1.6, continuam valendo)
const gen = doc(`<main><div class="card"><a href="/p/1"><img src="a.jpg"></a><a href="/p/1">Livro A</a><p>R$ 89,90 no Pix</p><p>ou 10x de R$ 9,49</p></div>
<div class="card"><a href="/p/2"><img src="b.jpg"></a><a href="/p/2">Livro B</a><div><span>R$ 120,00</span></div><div><span>3 x</span> <span>R$ 40,00</span> <span>sem juros</span></div></div>
<div class="card"><a href="/p/3"><img src="c.jpg"></a><a href="/p/3">Livro C</a><div class="installment">R$ 15,00</div><div><b>R$ 45,00</b></div></div></main>`);
const r3 = X.search(gen, null, "https://loja.test/");
eq("Parcela: Pix + '10x de R$ 9,49'", r3.find((i) => i.title === "Livro A").price, 89.9);
eq("Parcela quebrada em spans", r3.find((i) => i.title === "Livro B").price, 120);
eq("Parcela por classe 'installment'", r3.find((i) => i.title === "Livro C").price, 45);

console.log("\n== Novo ou usado ==");
// Estante (ao vivo em 17/12): abas do quadro de compra
const estTabs = doc(`<html><body><main><div class="product"><h1>Torto arado</h1><div class="product__buybox__content"><div class="conditions"><div class="conditions__tabs"><div class="conditions__tabs__list">
<div class="conditions__tabs__item active"><a class="conditions__tabs__link">usados <span class="starting-at">A partir de R$ 34,20 + Frete</span></a></div>
<div class="conditions__tabs__item"><a class="conditions__tabs__link">novos <span class="starting-at">A partir de R$ 40,00 + Frete</span></a></div></div></div></div>
<div class="book-copy book-copy--buy-box">Descrição: exemplar novo e lacrado! <span class="book-copy__price__sale-price"><b>R$ 40,00</b></span></div></div></div></main></body></html>`);
const et = X.product(estTabs, rec("estante", TA));
eq("Estante: aba mais barata é de usados", [et.price, et.used], [34.2, true]);
const estTabsNovo = doc(estTabs.documentElement.outerHTML.replace("34,20", "44,20"));
const etn = X.product(estTabsNovo, rec("estante", TA));
eq("Estante: aba mais barata é de novos", [etn.price, etn.used], [40, false]);
const mlUsado = doc(`<html><body><main><div class="ui-pdp-container__row"><span class="ui-pdp-subtitle">Usado  |  12 vendidos</span><h1 class="ui-pdp-title">Livro Torto Arado - Itamar Vieira Junior</h1>
<div class="ui-pdp-price__second-line"><span class="andes-money-amount">R$ 31,90</span></div></div></main></body></html>`);
const mu = X.product(mlUsado, rec("mercadolivre", TA));
eq("Mercado Livre: 'Usado | 12 vendidos'", [mu.price, mu.used], [31.9, true]);
const cards = doc(`<main>
<div class="product-item"><a class="product-item__link" href="/livro/a"><img src="x.jpg"></a><h2 class="product-item__name">Torto Arado</h2><p class="product-item__author">Itamar Vieira Junior</p><p data-auto="price">R$ 35,00</p><p class="product-item__variations">57 novos 42 usados</p></div>
<div class="product-item"><a class="product-item__link" href="/livro/b"><img src="x.jpg"></a><h2 class="product-item__name">Torto Arado</h2><p class="product-item__author">Itamar Vieira Junior</p><p data-auto="price">R$ 54,90</p><p class="product-item__variations">1 usado</p></div>
<div class="product-item"><a class="product-item__link" href="/livro/c"><img src="x.jpg"></a><h2 class="product-item__name">Livro Torto Arado Seminovo</h2><p data-auto="price">R$ 29,90</p></div>
<div class="product-item"><a class="product-item__link" href="/livro/d"><img src="x.jpg"></a><h2 class="product-item__name">Torto Arado</h2><p data-auto="price">R$ 59,90</p><p class="product-item__variations">3 novos</p></div></main>`);
const cs = X.search(cards, S.estante.recipe, "https://www.estantevirtual.com.br/busca");
eq("Busca: '57 novos 42 usados' = não dá para saber", cs[0].used, null);
eq("Busca: '1 usado'", cs[1].used, true);
eq("Busca: 'Seminovo' no título", cs[2].used, true);
eq("Busca: '3 novos'", cs[3].used, false);

module.exports = { fail, total };
if (require.main === module) {
  console.log(fail ? `\n${fail} de ${total} FALHARAM` : `\n${total} testes, tudo certo`);
  process.exit(fail ? 1 : 0);
}
