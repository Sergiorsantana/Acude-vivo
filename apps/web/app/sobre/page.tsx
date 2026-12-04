export const metadata = { title: "Sobre os dados — Açude Vivo" };

export default function Sobre() {
  return (
    <main className="sobre">
      <a href="/">← Voltar ao mapa</a>
      <div className="eyebrow">Metodologia</div>
      <h1>Sobre os dados do Açude Vivo</h1>
      <p>O Açude Vivo junta dados públicos sobre os açudes e o abastecimento de água dos municípios do Nordeste em um único mapa. Os números vêm direto das fontes oficiais. O app só calcula a situação de cada município e as previsões, explicadas abaixo.</p>

      <h2>Fontes</h2>
      <div className="wrap"><table>
        <thead><tr><th>Dado</th><th>Fonte</th><th>Atualização</th></tr></thead>
        <tbody>
          <tr><td>Volume, cota e capacidade dos açudes</td><td><a href="https://www.ana.gov.br/sar0/Medicao" target="_blank" rel="noopener">ANA — SAR</a> (Sistema de Acompanhamento de Reservatórios)</td><td>Diária, conforme os órgãos estaduais informam</td></tr>
          <tr><td>Localização das barragens</td><td><a href="https://www.snisb.gov.br" target="_blank" rel="noopener">ANA — SNISB</a>; quando não encontrada, ponto de captação do Atlas Águas</td><td>Cadastro</td></tr>
          <tr><td>Qual açude abastece cada município</td><td><a href="https://www.snirh.gov.br" target="_blank" rel="noopener">ANA — Atlas Águas</a> (captações superficiais)</td><td>Estudo de 2021</td></tr>
          <tr><td>População</td><td><a href="https://www.ibge.gov.br/estatisticas/sociais/trabalho/22827-censo-demografico-2022.html" target="_blank" rel="noopener">IBGE — Censo 2022</a></td><td>Censo</td></tr>
          <tr><td>Limites municipais</td><td>IBGE — Malha municipal (API de malhas)</td><td>Anual</td></tr>
          <tr><td>Canais da Transposição e municípios beneficiados</td><td>ANA — Atlas Águas, PISF</td><td>Cadastro</td></tr>
          <tr><td>Área em seca por estado</td><td><a href="https://monitordesecas.ana.gov.br" target="_blank" rel="noopener">Monitor de Secas</a> (ANA, FUNCEME e parceiros)</td><td>Mensal</td></tr>
          <tr><td>Chuva dos últimos 30 dias e previsão de 15 dias</td><td><a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (modelos ECMWF, GFS e outros)</td><td>Diária</td></tr>
          <tr><td>Imagens de satélite</td><td>Esri World Imagery e World Imagery Wayback (Maxar, Earthstar Geographics)</td><td>Mosaicos periódicos</td></tr>
          <tr><td>Decretos de emergência e Carro-Pipa</td><td>Planilhas fornecidas por quem opera o app (ver abaixo)</td><td>Manual</td></tr>
        </tbody>
      </table></div>

      <h2>Como a situação é classificada</h2>
      <p><span className="sw" style={{ background: "var(--crit)" }} /><b>Crítico</b>: até 20% do volume.<br />
         <span className="sw" style={{ background: "var(--alert)" }} /><b>Alerta</b>: de 20% a 40%.<br />
         <span className="sw" style={{ background: "var(--ok)" }} /><b>Normal</b>: acima de 40%.</p>
      <p>A situação de um <b>município</b> é a do açude monitorado mais baixo entre os que o abastecem segundo o Atlas Águas. A ideia é mostrar o ponto mais frágil do abastecimento. Municípios que só captam água de poços, rios ou açudes fora do SAR aparecem como <b>sem açude monitorado</b>. Isso não quer dizer que estejam bem: quer dizer que não há medição pública para avaliar.</p>
      <p>Nos reservatórios do setor elétrico (Sobradinho, Luiz Gonzaga, Xingó, Pedra do Cavalo e Boa Esperança), o SAR informa o percentual do <b>volume útil</b>, que não é comparável ao volume total dos outros açudes.</p>

      <h2>Indicadores calculados</h2>
      <ul>
        <li><b>Reservatório equivalente</b>: soma dos volumes armazenados ÷ soma das capacidades dos açudes do SAR no estado ou na região. Os reservatórios do setor elétrico ficam de fora, seguindo o padrão dos boletins da ANA.</li>
        <li><b>Ritmo</b>: inclinação da reta de mínimos quadrados sobre as medições dos últimos 60 dias, em pontos percentuais por mês.</li>
        <li><b>Previsão 30, 60 e 90 dias</b>: o volume atual somado ao ritmo, limitado entre 0% e 100%.</li>
        <li><b>Autonomia</b>: dias até o açude chegar a 5% se o ritmo atual continuar. O limite de 5% é uma referência aproximada para o volume morto, que varia de açude para açude.</li>
        <li><b>Comparação com um ano atrás</b>: a medição mais próxima da mesma data do ano anterior, com tolerância de 12 dias.</li>
        <li><b>População em municípios críticos</b>: soma da população do Censo 2022 dos municípios classificados como críticos.</li>
      </ul>
      <div className="box"><b>Atenção:</b> a previsão e a autonomia são extrapolações simples. Não consideram chuvas futuras, mudanças de operação, liberação de água pela Transposição nem a evaporação maior no fim do ano. Servem para priorizar onde olhar, não substituem a análise dos órgãos gestores.</div>

      <h2>Chuva</h2>
      <p>A chuva dos últimos 30 dias e a previsão para os próximos 15 dias vêm do Open-Meteo, que combina modelos de grandes centros de meteorologia (ECMWF, GFS e outros). Os valores são calculados no ponto central de cada município e de cada açude. A chuva &quot;observada&quot; também é uma estimativa de modelo, não a medição de um pluviômetro, e a previsão pode mudar de um dia para o outro.</p>

      <h2>Assistente &quot;Perguntar&quot;</h2>
      <p>A aba Perguntar responde perguntas em português consultando só os dados desta página. Ela identifica o município, açude ou estado citado e o tipo de pergunta (situação, chuva, autonomia, população, ranking), busca os registros e monta a resposta com a fonte e a data. Não há modelo de IA generativa: se a informação não estiver nos dados, o assistente diz que não encontrou em vez de inventar. Por isso também não tem custo e funciona sem internet depois que a página carrega.</p>

      <h2>Alertas</h2>
      <p>O app gera um alerta quando um açude cai abaixo de 20% ou de 10% nos últimos 30 dias, ou quando um açude que abastece cidades pode chegar a 5% em até 120 dias. Açudes com medição mais antiga que 45 dias não geram alerta.</p>

      <h2>Decretos de emergência e Operação Carro-Pipa</h2>
      <p>O S2iD (Defesa Civil) e a Operação Carro-Pipa não publicam esses dados em formato que permita baixar automaticamente. Para incluí-los, salve uma planilha CSV na pasta <code>dados_externos</code> com o nome <code>decretos.csv</code> ou <code>carro_pipa.csv</code>. Ela precisa de uma coluna <code>cod_ibge</code> e pode ter outras colunas, como data, portaria ou tipo de desastre, que aparecem no mapa. Depois rode a atualização. Há modelos prontos na pasta.</p>

      <h2>Limitações conhecidas</h2>
      <ul>
        <li>Alguns açudes do SAR não foram localizados no cadastro de barragens e não aparecem no mapa. Eles continuam no CSV e nos totais.</li>
        <li>A ligação entre açude e município é feita pelo nome do corpo d&apos;água no Atlas Águas e pode errar quando há açudes com nomes parecidos no mesmo estado.</li>
        <li>O Atlas Águas é de 2021. Sistemas de abastecimento novos ou alterados depois disso podem não aparecer.</li>
        <li>A frequência de medição varia por estado. Açudes com medição antiga são sinalizados no mapa.</li>
        <li>As imagens de satélite servem para comparação visual. O app não mede a área do espelho d&apos;água a partir das imagens.</li>
      </ul>
    </main>
  );
}
