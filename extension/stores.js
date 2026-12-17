// Lojas que já vêm configuradas. {q} = busca codificada, {q-} = palavras unidas por hífen.
// strict: usa só os campos de preço da receita (nunca "o menor R$ do bloco", que pode ser parcela).
// confirm: o preço da busca é só uma pista; o preço que vale é lido na página do produto.
// productArea: bloco principal da página do produto (fora dele ficam as vitrines de sugestão).
// productMin: a página do produto lista vários exemplares da mesma edição; vale o menor.
// pix: a loja mostra "ou R$ X no Pix" ao lado do preço; vale o preço no Pix.
// productConditions / productCondition / condition: onde a loja diz se é novo ou usado.
// condFromProduct: a busca não diz se a oferta é nova ou usada; confere na página do livro.
globalThis.RADAR_BUILTIN_STORES = [
  {
    id: "amazon",
    name: "Amazon",
    searchUrl: "https://www.amazon.com.br/s?k={q}&i=stripbooks",
    withAuthor: true,
    recipe: {
      card: 'div[data-component-type="s-search-result"]',
      title: "h2",
      link: 'a.a-link-normal[href*="/dp/"]',
      price: ".a-price:not([data-a-strike]) .a-offscreen",
      img: "img.s-image",
      author: ".a-row.a-size-base.a-color-secondary",
      extra: "a.a-text-bold",
      strict: true,
      productArea: "#ppd",
      productPrice:
        "#tp_price_block_total_price_ww .a-offscreen, .apexPriceToPay .a-offscreen, #corePrice_feature_div .a-price .a-offscreen, #price",
    },
  },
  {
    id: "estante",
    name: "Estante Virtual",
    // o cartão da busca junta novos e usados: a página do livro diz qual é o mais barato
    condFromProduct: true,
    searchUrl: "https://www.estantevirtual.com.br/busca?q={q}",
    withAuthor: true,
    recipe: {
      card: ".product-item",
      title: ".product-item__name",
      link: "a.product-item__link",
      price: '[data-auto="price"]',
      img: "img.product-item__image",
      author: ".product-item__author",
      extra: ".product-item__variations",
      strict: true,
      productPrice: ".book-copy__price__sale-price",
      productMin: true,
      // abas "usados a partir de…" / "novos a partir de…" do quadro de compra
      productConditions: ".product__buybox__content .conditions__tabs__item",
    },
  },
  {
    id: "mercadolivre",
    name: "Mercado Livre",
    searchUrl: "https://lista.mercadolivre.com.br/{q-}",
    withAuthor: false,
    recipe: {
      card: "li.ui-search-layout__item, .poly-card",
      title: ".poly-component__title, .ui-search-item__title",
      link: "a.poly-component__title, a.ui-search-link",
      price: ".poly-price__current .andes-money-amount, .ui-search-price__second-line .andes-money-amount",
      img: "img",
      strict: true,
      productPrice: ".ui-pdp-price__second-line .andes-money-amount",
      productCondition: ".ui-pdp-subtitle",
      condition: ".poly-component__item-condition, .ui-search-item__group__element--condition",
    },
  },
  {
    id: "magalu",
    name: "Magazine Luiza",
    searchUrl: "https://www.magazineluiza.com.br/busca/{q}/",
    withAuthor: false,
    recipe: {
      card: '[data-testid="product-card-container"]',
      title: '[data-testid="product-title"]',
      price: '[data-testid="price-value"]',
      img: 'img[data-testid="image"]',
      strict: true,
      productPrice: '[data-testid="price-value"]',
    },
  },
  {
    id: "leitura",
    name: "Livraria Leitura",
    searchUrl: "https://leitura.com.br/catalogo?q={q}",
    withAuthor: false,
    render: true,
    // A Leitura é uma rede: o "a partir de" da busca pode ser o preço de uma loja física
    // de outra cidade. O preço que vale é o da loja do site, lido na página do produto.
    confirm: true,
    priceNote: "no Pix",
    recipe: {
      card: 'article[data-testid="leitura-product-card"]',
      title: "h3",
      author: "h3 ~ p, p.line-clamp-1",
      link: 'a[href*="/produto/"]',
      img: "img",
      // dez/2026: o cartão mostra "A partir de R$ 69,68 ou R$ 66,20 no PIX"
      pix: true,
      strict: true,
      // só o preço do site; as linhas "price-pair" são das lojas físicas
      productPrice: '[data-testid="product-price"]',
    },
  },
  {
    id: "travessa",
    name: "Livraria da Travessa",
    searchUrl: "https://www.travessa.com.br/Busca.aspx?d=1&bt={q}&cta=00&codtipoartigocomercial=1",
    withAuthor: false,
    confirm: true,
    recipe: {
      card: "section.search-result-item",
      title: ".busca-produto-titulo",
      link: ".busca-produto-titulo a",
      price: '[id$="lblPreco"]',
      img: "img.busca-produto-imagem",
      author: '[id$="lblNomAutor"]',
      extra: '[id$="txtTipoArtigo"]',
      strict: true,
      productPrice: "#litPreco",
    },
  },
];
