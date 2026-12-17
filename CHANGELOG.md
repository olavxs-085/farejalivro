# Histórico de versões

## 1.6.1 — 17/12/2026

- **Rastreio do livro, não de uma página.** Antes, a extensão acompanhava só o anúncio que você marcou. Agora ela guarda a edição que você marcou e, a cada conferência, busca de novo na loja, junta todas as ofertas dessa mesma edição e fica com a mais barata. O link do preço leva direto para essa oferta, e a linha mostra de quantas ofertas veio ("menor de 3 ofertas").
- **Mesma edição, de verdade.** Edição comemorativa, capa dura, box, quadrinhos, e-book, outro volume ("livro 2") e livros com nome parecido ("Torto arado em dez dobras") não entram na conta.
- **Nunca mais preço de sugestão.** Quando o livro esgota ou sai do site, a extensão não pega o preço das vitrines "Quem viu também", "Mais vendidos" ou "Produtos relacionados", nem da faixa de frete. A loja aparece como "sem oferta desde dd/mm" e não conta como "mais barato agora". A extensão continua procurando todo dia.
- **Página errada não vale.** Se a página do produto não é do livro (a loja redirecionou para outra coisa), o preço é ignorado.
- **Novos e usados juntos, com etiqueta.** Entram na conta exemplares novos e usados da mesma edição; quando a oferta mais barata é usada, ela aparece com a etiqueta "usado" (em Meus livros, nos resultados da busca e no aviso de preço).
- **Estante Virtual:** vale o exemplar mais barato da edição (antes era o primeiro da lista), lido nas abas "novos" e "usados" da página do livro.
- **Livraria Leitura:** ajustada ao site novo (dez/2026); o preço continua sendo o do Pix.
- Livros que você já acompanhava passam para o rastreio sozinhos, na próxima conferência.

## 1.6.0 — 18/11/2026

- **Preço certo, sem parcela.** O leitor de preço não pega mais o valor da parcela ("5x de R$ 52,22") em nenhuma loja. Vale para as lojas padrão e para as lojas que você adicionou.
- **Leitura e Travessa conferidas na página do produto.** O preço da busca é só uma pista; o que entra em Meus livros vem da página do produto. Na Leitura, o preço mostrado é o do Pix, com a etiqueta "no Pix".
- **Trava de preço estranho.** Se um preço vier muito abaixo das outras lojas ou cair mais da metade de um dia para o outro, ele aparece como "preço a confirmar" e não dispara aviso nem latido.
- **Selo kit/box** nos resultados, para não comparar uma caixa com um volume só. Kits não vêm mais marcados sozinhos.
- **O Cãopítulo fareja com você.** Durante a busca, o cachorro do topo mexe o nariz, uma barrinha de 5 segundos mostra o andamento e as lojas aparecem uma a uma. No fim, ele late (se o som estiver ligado).
- **Aba Promoções.** Promoções relâmpago de livros postadas hoje por perfis de ofertas no Bluesky, com filtros (dos meus livros, até R$ 30, só livro físico). Avisos de e-book, quadrinhos, box e capa dura.
- **Aviso de promoção.** Quando um livro que você acompanha aparece numa promoção do dia, chega um aviso do Chrome e o livro ganha a etiqueta "promoção hoje" (dá para desligar na aba Lojas).
- **Promobit e Pelando.** Botões "alerta no Promobit" e "ver no Pelando" em cada livro e no fim da busca. Eles só abrem a busca do livro no site deles.
- **Painel da equipe:** nova aba Promoções para escolher os perfis de ofertas acompanhados e esconder promoções erradas para todos. Banco: `supabase/1.6-promocoes.sql`.

## 1.5.0 — 12/11/2026

- **Aba Indicações:** livros indicados pela equipe e pelos leitores, com busca de categorias (terror, romance, romantasia e outras). As categorias escolhidas ficam salvas.
- **Indicar um livro:** qualquer pessoa pode indicar. A equipe revisa antes de publicar. Limite de 3 por dia.
- **Comprar no Mercado Livre:** as indicações da equipe têm link de afiliado, com aviso claro na tela. Comprar por ele ajuda o projeto e não custa nada a mais.
- **Monitorar preço** direto de uma indicação.
- **Número no ícone** quando chegam indicações novas nas suas categorias, e aviso opcional do Chrome.
- **Conferência e avisos (aba Lojas):** escolha conferir os preços todo dia ou toda semana; avisos quando bater o preço-alvo, quando chegar no menor preço já visto e quando o preço cair 5% a 30% ou mais (cada um liga e desliga).
- **Latido:** os avisos de preço tocam um latido (dá para desligar e ouvir na hora).
- Painel da equipe na pasta `equipe/` e estrutura do banco em `supabase/schema.sql`.

## 1.0.1 — 11/11/2026

- Descrição da extensão revisada para a Chrome Web Store.

## 1.0.0 — 11/11/2026

Primeira versão.

- Busca de livros por título e autor em 6 lojas: Amazon, Estante Virtual, Mercado Livre, Magazine Luiza, Livraria Leitura e Livraria da Travessa.
- Escolha da edição em cada loja, com o resultado mais parecido já marcado.
- Conferência diária dos preços com o Chrome aberto.
- Preço-alvo com notificação.
- Relatório mensal com gráfico e opção de salvar em PDF.
- Lojas extras adicionadas pelo próprio usuário.
- Modo claro, escuro e automático.
- Seção de apoio com Pix e Buy Me a Coffee.
