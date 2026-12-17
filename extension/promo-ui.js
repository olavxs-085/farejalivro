// FarejaLivro — aba Promoções, faixa em Meus livros e blocos na busca (usa h, $, brl, selectTab, prefill e renderBooks do app.js).
(() => {
  const PR = globalThis.FarejaPromos;
  const st = { dados: null, matches: {}, filtro: "todas", carregando: false, books: [] };
  const seguro = (u) => (/^https?:\/\//i.test(u || "") ? u : null);

  function haQuanto(iso) {
    const min = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000));
    if (min < 60) return "há " + min + " min";
    const hh = Math.round(min / 60);
    return "há " + hh + " h";
  }

  function capa(p) {
    const box = h("div", { class: "deal-cover", "aria-hidden": "true" });
    const txt = () => (box.textContent = p.titulo);
    if (seguro(p.capa)) {
      const img = h("img", { src: p.capa, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
      img.onerror = () => { img.remove(); txt(); };
      box.append(img);
    } else txt();
    return box;
  }

  function jaMonitora(p) {
    return st.books.some((b) => PR.ehDoLivro(p, b));
  }

  function monitorar(p) {
    selectTab("tab-books");
    prefill({ title: p.titulo, author: "", target: "" });
    $("#formSearch").requestSubmit();
  }

  function comparacao(p) {
    if (PR.ehEbook(p)) return h("div", { class: "deal-cmp neutro" }, "É e-book (Kindle), não o livro físico que você acompanha.");
    const m = p.melhorAntes;
    if (!m || !m.preco) return null;
    const dif = m.preco - p.preco;
    if (dif > 0.009) return h("div", { class: "deal-cmp" }, `${brl(dif)} abaixo do melhor preço que eu achei pra você (${brl(m.preco)} na ${m.loja})`);
    return h("div", { class: "deal-cmp neutro" }, `Seu melhor preço ainda é ${brl(m.preco)} na ${m.loja}`);
  }

  function cartao(p, meu) {
    const pills = h("div", { class: "ind-tags" });
    if (meu) pills.append(h("span", { class: "pill promo" }, "Seu livro"));
    pills.append(h("span", { class: "pill" }, p.loja));
    for (const e of p.edicao || []) if (e !== "capa dura") pills.append(h("span", { class: "pill warn" }, e));
    const preco = h("div", { class: "deal-price" }, h("b", {}, brl(p.preco)));
    if (p.preco_antigo && p.preco_antigo > p.preco) {
      preco.append(h("span", { class: "strike" }, brl(p.preco_antigo)), h("span", { class: "pill down" }, "−" + Math.round((1 - p.preco / p.preco_antigo) * 100) + "%"));
    }
    const acoes = h("div", { class: "ind-actions" });
    if (seguro(p.link)) acoes.append(h("a", { class: "btn primary", href: p.link, target: "_blank", rel: "noopener noreferrer" }, "Ir pra loja"));
    acoes.append(h("a", { class: "btn soft", href: p.post_url, target: "_blank", rel: "noopener noreferrer" }, "Ver o post"));
    if (meu || jaMonitora(p)) acoes.append(h("span", { class: "mon-on" }, "✓ já monitorando"));
    else acoes.append(h("button", { class: "btn quiet", type: "button", onclick: () => monitorar(p) }, "+ monitorar preço"));
    return h("article", { class: "deal" + (meu ? " mine" : "") },
      capa(p),
      h("div", { class: "deal-body" },
        pills,
        h("h3", {}, p.titulo),
        p.detalhe ? h("div", { class: "by" }, p.detalhe) : null,
        preco,
        meu ? comparacao(p) : null,
        h("div", { class: "deal-meta" }, haQuanto(p.publicado_em) + " · post de ", h("b", {}, "@" + String(p.perfil).replace(/\.bsky\.social$/, "")), " no Bluesky"),
        acoes
      )
    );
  }

  function meusDeHoje() {
    const out = [];
    for (const b of st.books) for (const p of st.matches[b.id] || []) out.push({ p, b });
    return out;
  }

  function filtrar(lista) {
    const f = st.filtro;
    return lista.filter((p) => {
      if (f === "30") return p.preco <= 30;
      if (f === "fisico") return !(p.edicao || []).includes("e-book (Kindle)");
      if (f === "meus") return st.books.some((b) => PR.ehDoLivro(p, b));
      return true;
    });
  }

  function desenharPainel() {
    const d = st.dados;
    const quando = $("#promoQuando");
    const meus = $("#promoMeus"), grid = $("#promoGrid"), vazio = $("#promoVazio");
    meus.textContent = "";
    grid.textContent = "";
    if (!d) {
      quando.textContent = st.carregando ? "procurando…" : "sem conexão";
      vazio.hidden = st.carregando;
      vazio.textContent = "Não consegui ler as promoções agora. Confira a internet e clique em Atualizar.";
      return;
    }
    quando.className = "pill" + (d.offline ? " err" : " down");
    quando.textContent = d.offline ? "sem conexão · cópia de " + haQuanto(d.at).replace("há ", "") : "atualizado " + haQuanto(d.at);
    const mine = meusDeHoje();
    if (mine.length) {
      meus.append(h("div", { class: "sec-label mine" }, "Dos seus livros"));
      for (const { p } of mine) meus.append(cartao(p, true));
    }
    const lista = filtrar(d.itens);
    $("#promoTodasLabel").hidden = !lista.length;
    for (const p of lista) grid.append(cartao(p, false));
    vazio.hidden = !!lista.length;
    vazio.textContent = d.itens.length ? "Nenhuma promoção de hoje com esse filtro." : "Ainda não apareceu promoção de livro hoje. Eu procuro de novo de hora em hora.";
  }

  function desenharFaixa() {
    const box = $("#promoBanner");
    box.textContent = "";
    const mine = meusDeHoje();
    const count = $("#countPromo");
    count.hidden = !mine.length;
    count.textContent = mine.length;
    moveThumb();
    if (!mine.length) return;
    // destaque: livro físico mais barato (e-book só se não houver outro)
    const { p, b } = [...mine].sort((x, y) => x.p.ebook - y.p.ebook || x.p.preco - y.p.preco)[0];
    const cmp = p.ebook ? " (e-book, não o livro físico)." : p.melhorAntes && p.melhorAntes.preco > p.preco ? ` É ${brl(p.melhorAntes.preco - p.preco)} mais barato que o melhor preço que eu achei (${brl(p.melhorAntes.preco)} na ${p.melhorAntes.loja}).` : p.melhorAntes ? ` O melhor preço que eu achei ainda é ${brl(p.melhorAntes.preco)} na ${p.melhorAntes.loja}.` : ".";
    box.append(
      h("div", { class: "promo-banner", role: "status" },
        h("div", { class: "ic", "aria-hidden": "true" }, "%"),
        h("div", { class: "txt" }, "Promoção hoje: ", h("b", {}, b.title), " por ", h("b", { class: "p" }, brl(p.preco)), " na " + p.loja + (cmp.startsWith(" (") || cmp === "." ? "" : ".") + cmp,
          h("small", {}, `Vi num post de @${String(p.perfil).replace(/\.bsky\.social$/, "")} no Bluesky ${haQuanto(p.publicado_em)}. Promoção relâmpago acaba rápido.`)),
        h("button", { class: "btn promo small-btn", type: "button", onclick: () => { selectTab("tab-promo"); window.scrollTo({ top: 0 }); } }, mine.length > 1 ? `Ver as ${mine.length} promoções` : "Ver promoção")
      )
    );
  }

  async function carregar(forcar) {
    if (st.carregando) return;
    st.carregando = true;
    desenharPainel();
    try {
      st.dados = await PR.obter(forcar ? 0 : 30);
    } catch (e) {
      st.dados = await PR.lerCache();
    }
    st.carregando = false;
    await recasar();
  }

  async function recasar() {
    const { books } = await E.getState();
    st.books = books;
    st.matches = st.dados ? PR.casar(st.dados.itens, books, E.currentBest) : {};
    desenharPainel();
    desenharFaixa();
    if (typeof renderBooks === "function") renderBooks();
  }

  // ---------- Usado pelo app.js ----------
  // melhor promoção de hoje para um livro de Meus livros (para a etiqueta no cartão)
  function promoDoLivro(bookId) {
    const l = st.matches[bookId];
    return l && l.length ? l[0] : null;
  }

  function botoesFora(titulo, autor, classe) {
    return [
      h("a", { class: classe, href: PR.promobitUrl(titulo, autor), target: "_blank", rel: "noopener noreferrer", title: "Abre a busca deste livro no Promobit. Lá você entra na sua conta e cria o alerta na lista de desejos." }, "alerta no Promobit"),
      h("a", { class: classe, href: PR.pelandoUrl(titulo), target: "_blank", rel: "noopener noreferrer", title: "Abre as promoções deste livro no Pelando." }, "ver no Pelando"),
    ];
  }

  // blocos que entram no fim dos resultados da busca
  function blocosDaBusca(titulo, autor) {
    const out = [];
    const falso = { id: "_busca", title: titulo, author: autor };
    const achadas = st.dados ? st.dados.itens.filter((p) => PR.ehDoLivro(p, falso)) : [];
    if (achadas.length) {
      const bloco = h("div", { class: "store-block promo-block chega" }, h("div", { class: "store-head" }, h("strong", {}, "Promoção de hoje"), h("span", { class: "pill promo" }, "vista no Bluesky")));
      for (const p of achadas.slice(0, 3)) bloco.append(cartao(p, false));
      out.push(bloco);
    }
    const [a, b] = botoesFora(titulo, autor, "btn soft");
    a.textContent = "Criar alerta deste livro no Promobit";
    b.textContent = "Ver promoções deste livro no Pelando";
    out.push(
      h("div", { class: "more-ways chega" },
        h("div", { class: "t" }, h("b", {}, "Mais jeitos de achar barato"), h("span", {}, "Abrem o site deles já com a busca deste livro.")),
        h("div", { class: "btns" }, a, b)
      )
    );
    return out;
  }

  // ---------- Eventos ----------
  document.querySelectorAll("[data-pf]").forEach((b) =>
    b.addEventListener("click", () => {
      st.filtro = b.dataset.pf;
      document.querySelectorAll("[data-pf]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      desenharPainel();
    })
  );
  $("#btnPromoAtualizar").addEventListener("click", () => carregar(true));
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== "local") return;
    if (ch.books) recasar();
    if (ch.promoCache && !st.carregando && ch.promoCache.newValue) {
      st.dados = ch.promoCache.newValue;
      recasar();
    }
  });
  if (location.hash === "#promocoes") selectTab("tab-promo");

  globalThis.FarejaPromoUI = { promoDoLivro, botoesFora, blocosDaBusca, carregar };
  carregar(false);
})();
