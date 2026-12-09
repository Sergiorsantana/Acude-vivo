// Leva os endereços antigos do GitHub Pages para as páginas equivalentes do site na Vercel.
// Ex.: /Acude-vivo/monitor-reservatorios/relatorio.html?uf=PB  ->  /relatorio?uf=PB
(function () {
  var NOVO = "https://acude-vivo-web.vercel.app";
  var caminho = location.pathname.replace(/^\/Acude-vivo/i, "").replace(/^\/monitor-reservatorios/i, "");
  var destino = "/";
  if (/relatorio(\.html)?\/?$/i.test(caminho)) destino = "/relatorio";
  else if (/sobre(\.html)?\/?$/i.test(caminho)) destino = "/sobre";
  location.replace(NOVO + destino + location.search + location.hash);
})();
