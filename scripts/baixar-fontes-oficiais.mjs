#!/usr/bin/env node
// Baixa o corpus de normas/manuais oficiais que sustentam os BRIEFs de contabilidade
// (ECD/ECF, NFS-e, DCTFWeb/MIT, EFD-Contribuicoes, CNAB, depreciacao, ISS).
//
// Os binarios NAO vao pro git (ver .gitignore de docs/accounting/fontes-oficiais);
// o que vai e o MANIFEST.md gerado aqui, com tamanho + sha256 de cada arquivo. E ele
// que denuncia reedicao silenciosa: rodar de novo e comparar o hash.
//
// Uso:
//   node scripts/baixar-fontes-oficiais.mjs            # baixa o que falta
//   node scripts/baixar-fontes-oficiais.mjs --forcar   # rebaixa tudo (checar reedicao)
//   node scripts/baixar-fontes-oficiais.mjs --so=<id>
//
// atalho: fetch + writeFile, sem lib de download nem cache. Host que passar a exigir
// cookie/JS aparece como FALHOU no manifesto e o dono baixa pelo navegador.

import { createHash } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const DESTINO = path.join(process.cwd(), 'docs', 'accounting', 'fontes-oficiais');
const NFSE = 'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual';

// `assunto` = o que no projeto depende deste documento.
// `tipo`: 'arquivo' (baixa direto) | 'rfb-ato' (API do Normas + anexos) | 'indice' (pagina de navegacao).
const FONTES = [
  // ---- Imobilizado / depreciacao -------------------------------------------------
  {
    id: 'in-1700-2017',
    assunto: 'Imobilizado — taxas de depreciacao (Anexo III)',
    titulo: 'IN RFB 1.700/2017 (texto multivigente + 14 anexos)',
    tipo: 'rfb-ato',
    idAto: 81268,
    arquivo: 'IN-RFB-1700-2017.json',
  },
  // ---- Retificacao ---------------------------------------------------------------
  {
    id: 'in-2003-2021',
    assunto: 'Retificacao da ECD',
    titulo: 'IN RFB 2.003/2021',
    tipo: 'rfb-ato',
    idAto: 114965,
    arquivo: 'IN-RFB-2003-2021-ECD.json',
  },
  {
    id: 'in-2004-2021',
    assunto: 'Retificacao da ECF',
    titulo: 'IN RFB 2.004/2021',
    tipo: 'rfb-ato',
    idAto: 114966,
    arquivo: 'IN-RFB-2004-2021-ECF.json',
  },
  // ---- SPED ----------------------------------------------------------------------
  {
    id: 'manual-ecf-l12',
    assunto: 'ECF Fase 3 — blocos L/M/N, e-Lalur',
    titulo: 'Manual de Orientacao do Leiaute 12 da ECF (ADE Cofis 02/2026)',
    tipo: 'arquivo',
    url: 'http://sped.rfb.gov.br/arquivo/download/8003',
    arquivo: 'Manual-ECF-Leiaute-12.pdf',
  },
  {
    id: 'manual-ecd-l9',
    assunto: 'ECD / J930 — o campo que trava o PVA (D8)',
    titulo: 'Manual de Orientacao do Leiaute 9 da ECD (ADE Cofis 01/2026)',
    tipo: 'arquivo',
    url: 'http://sped.rfb.gov.br/arquivo/download/7990',
    arquivo: 'Manual-ECD-Leiaute-9.pdf',
  },
  {
    id: 'tabelas-dinamicas-ecf',
    assunto: 'X2 (plano referencial) + linhas de L/M/N/P (TIPO e FORMULA)',
    titulo: 'Tabelas Dinamicas e Planos Referenciais da ECF, Leiaute 12 (28/05/2026)',
    tipo: 'arquivo',
    url: 'http://sped.rfb.gov.br/arquivo/download/8002',
    arquivo: 'RFB-Tabelas-Dinamicas-ECF-Leiaute-12.xlsx',
  },
  {
    id: 'guia-efd-contrib',
    assunto: 'EFD-Contribuicoes',
    titulo: 'Guia Pratico da EFD-Contribuicoes v1.35',
    tipo: 'arquivo',
    url: 'http://sped.rfb.gov.br/arquivo/download/5836',
    arquivo: 'Guia-Pratico-EFD-Contribuicoes-v1.35.pdf',
  },
  {
    id: 'indice-sped',
    assunto: 'PVA e manuais — indice',
    titulo: 'Indice de manuais e validadores do SPED',
    tipo: 'indice',
    url: 'http://sped.rfb.gov.br/pasta/show/1644',
    arquivo: 'SPED-indice-manuais.html',
  },
  {
    id: 'indice-efd-manuais',
    assunto: 'EFD-Contribuicoes — indice de versoes do guia',
    titulo: 'Pasta de manuais da EFD-Contribuicoes (todas as versoes)',
    tipo: 'indice',
    url: 'http://sped.rfb.gov.br/pasta/show/1989',
    arquivo: 'EFD-Contribuicoes-indice-manuais.html',
  },
  // ---- NFS-e nacional ------------------------------------------------------------
  // O "manual" e um guia de 6 paginas; o leiaute e as regras de negocio estao nos
  // anexos XLSX e no pacote de XSD. Sem eles nao da pra implementar emissao.
  {
    id: 'nfse-manual-emissor',
    assunto: 'Emissao NFS-e — API do Emissor Publico Nacional',
    titulo: 'Manual dos Contribuintes — Emissor Publico, API (6 pg, aponta pro Anexo I)',
    tipo: 'arquivo',
    url: `${NFSE}/manual-contribuintes-emissor-publico-api-sistema-nacional-nfs-e-v1-2-out2025.pdf`,
    arquivo: 'NFSe-manual-contribuintes-emissor-publico-API.pdf',
  },
  {
    id: 'nfse-manual-adn',
    assunto: 'Emissao NFS-e — APIs do ADN (distribuicao)',
    titulo: 'Manual dos Contribuintes — Guia de Utilizacao das APIs do ADN',
    tipo: 'arquivo',
    url: `${NFSE}/manual-contribuintes-apis-adn-sistema-nacional-nfse.pdf`,
    arquivo: 'NFSe-manual-contribuintes-APIs-ADN.pdf',
  },
  {
    id: 'nfse-manual-judicial',
    assunto: 'Emissao NFS-e — decisao administrativa/judicial',
    titulo: 'Manual dos Contribuintes — Emissao por Decisao Administrativa ou Judicial',
    tipo: 'arquivo',
    url: `${NFSE}/manual-contribuintes-emissor-publico-api-emissao-decisao-administrativa-e-judicial.pdf`,
    arquivo: 'NFSe-manual-emissao-decisao-judicial.pdf',
  },
  {
    id: 'nfse-xsd',
    assunto: 'Emissao NFS-e — esquemas XSD (DPS, NFS-e, eventos)',
    titulo: 'NFSe-ESQUEMAS_XSD v1.01 (09/02/2026)',
    tipo: 'arquivo',
    url: `${NFSE}/nfse-esquemas_xsd-v1-01-20260209.zip`,
    arquivo: 'NFSe-ESQUEMAS_XSD-v1.01.zip',
  },
  {
    id: 'nfse-anexo-i',
    assunto: 'Emissao NFS-e — leiaute e regras de negocio da DPS/NFS-e',
    titulo: 'ANEXO I — SEFIN/ADN, DPS e NFS-e, v1.01 (09/02/2026)',
    tipo: 'arquivo',
    url: `${NFSE}/anexo_i-sefin_adn-dps_nfse-snnfse-v1-01-20260209.xlsx`,
    arquivo: 'NFSe-ANEXO-I-leiaute-DPS-NFSe-v1.01.xlsx',
  },
  {
    id: 'nfse-anexo-ii',
    assunto: 'Emissao NFS-e — eventos (cancelamento, substituicao)',
    titulo: 'ANEXO II — Pedido de Registro de Evento e Eventos, v1.01 (22/01/2026)',
    tipo: 'arquivo',
    url: `${NFSE}/anexo_ii-sefin_adn-pedregevt_evt-snnfse-v1-01-20260122.xlsx`,
    arquivo: 'NFSe-ANEXO-II-eventos-v1.01.xlsx',
  },
  {
    id: 'nfse-anexo-a',
    assunto: 'Emissao NFS-e — municipio IBGE / pais ISO2',
    titulo: 'ANEXO A — Municipio IBGE e Paises ISO2, v1.00 (10/12/2025)',
    tipo: 'arquivo',
    url: `${NFSE}/anexo_a-municipio_ibge-paises_iso2-v1-00-snnfse-20251210.xlsx`,
    arquivo: 'NFSe-ANEXO-A-municipios-paises-v1.00.xlsx',
  },
  {
    id: 'nfse-anexo-b',
    assunto: 'ISS — lista de servico nacional / NBS (casa com a LC 116)',
    titulo: 'ANEXO B — NBS2 e Lista de Servico Nacional, v1.01 (22/01/2026)',
    tipo: 'arquivo',
    url: `${NFSE}/anexo_b-nbs2-lista_servico_nacional-snnfse-v1-01-20260122.xlsx`,
    arquivo: 'NFSe-ANEXO-B-lista-servico-nacional-v1.01.xlsx',
  },
  {
    id: 'nfse-anexo-c',
    assunto: 'Reforma tributaria — indicadores de operacao IBS/CBS na NFS-e',
    titulo: 'ANEXO C — INDOP IBS/CBS, v1.01',
    tipo: 'arquivo',
    url: `${NFSE}/anexo-c-indop-ibscbs-snnfse-v1-01.xlsx`,
    arquivo: 'NFSe-ANEXO-C-INDOP-IBS-CBS-v1.01.xlsx',
  },
  {
    id: 'lc-116-2003',
    assunto: 'ISS — lista de servicos e local da prestacao',
    titulo: 'Lei Complementar 116/2003',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm',
    arquivo: 'LC-116-2003.html',
  },
  // ---- Custo de aquisicao por regime (X6, BRIEF BE-INCR-NFE-COST-REGIME §4 f1/f6/f7/f8) ----
  // Autorizado pelo dono em 2026-09-15 (questionario na sessao PROXIMOS-PASSOS-2026-09-14 passo 8).
  {
    id: 'rir-2018',
    assunto: 'Custo de aquisicao — tributo recuperavel nao integra o custo (art. 301 §3)',
    titulo: 'Decreto 9.580/2018 (RIR/2018)',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/decreto/d9580.htm',
    arquivo: 'Decreto-9580-2018-RIR.html',
  },
  {
    id: 'lei-10637-2002',
    assunto: 'PIS nao-cumulativo — credito 1,65% (art. 2/3)',
    titulo: 'Lei 10.637/2002',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/leis/2002/l10637.htm',
    arquivo: 'Lei-10637-2002-PIS.html',
  },
  {
    id: 'lei-10833-2003',
    assunto: 'COFINS nao-cumulativa — credito 7,6% (art. 2/3), monofasico sem credito (art. 3 §2 II), bebidas (art. 58-A)',
    titulo: 'Lei 10.833/2003',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/leis/2003/l10.833.htm',
    arquivo: 'Lei-10833-2003-COFINS.html',
  },
  {
    id: 'lei-14592-2023',
    assunto: 'ICMS fora da base do credito de PIS/COFINS (art. 6)',
    titulo: 'Lei 14.592/2023',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14592.htm',
    arquivo: 'Lei-14592-2023.html',
  },
  {
    id: 'lei-10147-2000',
    assunto: 'Monofasico — farmacia/perfumaria (NCM, F-X6-7 a)',
    titulo: 'Lei 10.147/2000',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/leis/l10147.htm',
    arquivo: 'Lei-10147-2000-monofasico-farmacia.html',
  },
  {
    id: 'lei-10485-2002',
    assunto: 'Monofasico — autopecas/veiculos (NCM, F-X6-7 a)',
    titulo: 'Lei 10.485/2002',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/leis/2002/l10485.htm',
    arquivo: 'Lei-10485-2002-monofasico-autopecas.html',
  },
  {
    id: 'lei-10865-2004',
    assunto: 'PIS/COFINS-Importacao e aliquotas por produto (monofasico, F-X6-7 a)',
    titulo: 'Lei 10.865/2004',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.865.htm',
    arquivo: 'Lei-10865-2004.html',
  },
  {
    id: 'lei-9718-1998',
    assunto: 'Monofasico — combustiveis (art. 4, F-X6-7 a)',
    titulo: 'Lei 9.718/1998',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/leis/l9718.htm',
    arquivo: 'Lei-9718-1998.html',
  },
  // Fase 1 do RACIOCINIO-ORDEM-POS-CONTADOR-2026-09-23 (passo 1.5, C-2) — autorizado pelo dono em 2026-09-25.
  {
    id: 'lei-13097-2015',
    assunto: 'Monofasico — bebidas frias (art. 14 e ss., NCM; substitui o art. 58-A da Lei 10.833)',
    titulo: 'Lei 13.097/2015',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13097.htm',
    arquivo: 'Lei-13097-2015-bebidas-frias.html',
  },
  {
    id: 'lc-123-2006',
    assunto: 'Simples Nacional — sem credito pelo regime normal (art. 23; §4 f4)',
    titulo: 'Lei Complementar 123/2006',
    tipo: 'arquivo',
    url: 'http://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm',
    arquivo: 'LC-123-2006-Simples.html',
  },
  // ---- Simples Nacional — calculo (PRE-ADR-SIMPLES-NACIONAL-CALCULO; dono autorizou em 29/09) ----
  {
    id: 'res-cgsn-140-2018',
    assunto: 'Simples — PGDAS-D, DAS, DEFIS, Anexo VI (CNAE x anexo); multivigente ja com a Res. CGSN 191/2026',
    titulo: 'Resolucao CGSN 140/2018 (texto multivigente + anexos)',
    tipo: 'rfb-ato',
    idAto: 92278,
    arquivo: 'Res-CGSN-140-2018.json',
  },
  {
    id: 'res-cgsn-196-2026',
    assunto: 'Simples — art. 21 III (excesso do ISS a federais e IBS, 2027) e Anexos I–V de 2027 em diante (lacunas 09b7, b535)',
    titulo: 'Resolucao CGSN 196/2026 (texto multivigente + Anexos I–V; DOU 24/11/2026)',
    tipo: 'rfb-ato',
    idAto: 154694,
    arquivo: 'Res-CGSN-196-2026.json',
  },
  {
    id: 'res-cgsn-140-2018-anexo-xi',
    assunto: 'MEI — Anexo XI (ocupacoes permitidas, Tabelas A e B; SIMPLES-PISO-ANEXO-XI F-AX-1) — fonte de scripts/anexo-xi-to-fixture.mjs',
    titulo: 'Resolucao CGSN 140/2018, Anexo XI (binario id 81177, red. Res. CGSN 182/2025, vigencia 01/10/2025)',
    tipo: 'arquivo',
    url: 'https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/92278/anexo/81177',
    arquivo: 'Res-CGSN-140-2018-Anexo-XI.pdf',
  },
  {
    id: 'manual-pgdas-defis',
    assunto: 'Simples — campos do PGDAS-D e da DEFIS (espelho F-SN-8/F-SN-9)',
    titulo: 'Manual do PGDAS-D e DEFIS a partir de 2018 (portal do Simples Nacional)',
    tipo: 'arquivo',
    url: 'https://www8.receita.fazenda.gov.br/SimplesNacional/Arquivos/manual/MANUAL_PGDAS-D_2018_V4.pdf',
    arquivo: 'Manual-PGDAS-D-DEFIS-2018-v4.pdf',
  },
  {
    id: 'rfb-noticia-cgsn-191',
    assunto: 'Simples — NFS-e nacional obrigatoria desde 01/11/2026 (Res. CGSN 191/2026)',
    titulo: 'Noticia RFB ago/2026 — NFS-e Nacional obrigatoria para ME e EPP a partir de 1/11/2026',
    tipo: 'arquivo',
    url: 'https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/agosto/simples-nacional-nfs-e-nacional-sera-obrigatoria-para-me-e-epp-a-partir-de-1o-de-novembro-de-2026',
    arquivo: 'RFB-noticia-CGSN-191-2026-NFSe.html',
  },
  {
    id: 'lei-12592-2012',
    assunto: 'Simples — salao-parceiro / profissional-parceiro (LC 123 art. 13 par. 1o-A; F-SN-12)',
    titulo: 'Lei 12.592/2012 (compilada, red. Lei 13.352/2016)',
    tipo: 'arquivo',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12592.htm',
    arquivo: 'Lei-12592-2012-salao-parceiro.html',
  },
  {
    id: 'ricms-sp-313e',
    assunto: 'Simples — ICMS-ST de perfumaria/higiene em SP (segregacao F-SN-6)',
    titulo: 'RICMS/SP (Decreto 45.490/2000) arts. 313-E e 313-F',
    tipo: 'arquivo',
    url: 'https://legislacao.fazenda.sp.gov.br/Paginas/art313e.aspx',
    arquivo: 'RICMS-SP-art313E-313F.html',
  },
  {
    id: 'portaria-sre-94-2025',
    assunto: 'Simples — fim da ST de perfumaria/higiene em SP a partir de 01/04/2026 (F-SN-6)',
    titulo: 'Portaria SRE 94/2025 (SP) — revoga o Anexo XI da Portaria CAT 68/2019',
    tipo: 'arquivo',
    url: 'https://legislacao.fazenda.sp.gov.br/Paginas/Portaria-SRE-94-de-2025.aspx',
    arquivo: 'Portaria-SRE-94-2025-SP.html',
  },
  // ---- DCTFWeb / MIT -------------------------------------------------------------
  {
    id: 'manual-mit',
    assunto: 'DCTFWeb — apuracao e confissao de tributos',
    titulo: 'Manual de Orientacao do MIT 1.0.14.02 (jan/2025)',
    tipo: 'arquivo',
    url: 'https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/declaracoes-e-demonstrativos/DCTFWeb/arquivos/manual-mit-1-0-14-02.pdf',
    arquivo: 'Manual-MIT-1.0.14.02.pdf',
  },
  {
    id: 'apis-mit',
    assunto: 'D4 — o MIT tem API (decide contratar Integra Contador)',
    titulo: 'Anuncio das APIs do MIT no Integra Contador (abr/2025)',
    tipo: 'arquivo',
    url: 'https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2025/abril/disponibilizadas-novas-apis-que-simplificam-e-facilitam-o-preenchimento-e-transmissao-da-dctfweb',
    arquivo: 'RFB-noticia-APIs-MIT-2025-04.html',
  },
  // ---- Remessa / retorno bancario ------------------------------------------------
  {
    id: 'cnab240',
    assunto: 'Remessa e retorno — CNAB 240',
    titulo: 'FEBRABAN Layout Padrao 240 posicoes, versao 10.11 (31/07/2023)',
    tipo: 'arquivo',
    url: 'https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20padrao%20CNAB240%20V%2010%2011%20-%2021_08_2023.pdf',
    arquivo: 'FEBRABAN-CNAB240-v10.11.pdf',
  },
  {
    id: 'febraban-portal',
    assunto: 'Remessa e retorno — indice de versoes',
    titulo: 'Portal FEBRABAN — layout 240',
    tipo: 'indice',
    url: 'https://portal.febraban.org.br/pagina/3053/33/pt-br/layout-240',
    arquivo: 'FEBRABAN-portal-layout-240.html',
  },
];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

// O SPA do Normas da RFB (normas.receita.../link.action) devolve so um shell de
// redirect. O texto vem desta API — e o path SEM /visao/... responde 403 ate no
// navegador, entao a visao e obrigatoria.
const rfbAtoUrl = (idAto) =>
  `https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/${idAto}/visao/multivigente`;
const rfbAnexoUrl = (idAto, idAnexo) =>
  `https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/${idAto}/anexo/${idAnexo}`;

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

async function buscar(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { buf: Buffer.from(await res.arrayBuffer()), tipo: res.headers.get('content-type') || '' };
}

// Um PDF/XLSX/ZIP que volta como HTML e pagina de erro ou de consentimento, nao o documento.
const MAGIC = { '.pdf': '%PDF', '.xlsx': 'PK', '.zip': 'PK' };
function conferirMagic(arquivo, buf) {
  const esperado = MAGIC[path.extname(arquivo)];
  if (!esperado) return null;
  const inicio = buf.subarray(0, esperado.length).toString('latin1');
  return inicio === esperado ? null : `conteudo nao e ${esperado} (veio "${inicio}")`;
}

// Converte o JSON de segmentos do ato em texto corrido grepavel.
function atoParaTexto(ato) {
  const linhas = [`${ato.epigrafeCompleta || ato.epigrafe?.numeroAto || ''}`, ''];
  const segmentos = [...(ato.outrosSegmentos || [])].sort(
    (a, b) => a.ordemSegmentoAto - b.ordemSegmentoAto,
  );
  for (const s of segmentos) {
    if (s.omitir) continue;
    const texto = String(s.textoIntegra || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&aacute;/g, 'á')
      .replace(/&amp;/g, '&')
      .trim();
    if (!texto) continue;
    // tachado = revogado/alterado; some do texto legivel se nao for marcado.
    linhas.push(s.tachado ? `[REVOGADO] ${texto}` : texto);
    if (s.arquivoBinario) {
      linhas.push(
        `    >> anexo binario: ${s.arquivoBinario.nomeArquivoBinario} (id ${s.arquivoBinario.idArquivoBinario}) — ver subpasta de anexos`,
      );
    }
  }
  return linhas.join('\n\n') + '\n';
}

async function baixarArquivo(fonte, forcar) {
  const destino = path.join(DESTINO, fonte.arquivo);
  if (existsSync(destino) && !forcar) {
    const buf = await readFile(destino);
    return { bytes: buf.length, sha256: sha(buf), estado: 'ja-existia' };
  }
  const { buf, tipo } = await buscar(fonte.url);
  const erro = conferirMagic(fonte.arquivo, buf);
  if (erro) return { bytes: buf.length, tipo, estado: `FALHOU ${erro}` };
  await writeFile(destino, buf);
  return { bytes: buf.length, tipo, sha256: sha(buf), estado: 'ok' };
}

async function baixarAto(fonte, forcar) {
  const destinoJson = path.join(DESTINO, fonte.arquivo);
  const base = fonte.arquivo.replace(/\.json$/, '');
  let buf;
  if (existsSync(destinoJson) && !forcar) {
    buf = await readFile(destinoJson);
  } else {
    ({ buf } = await buscar(rfbAtoUrl(fonte.idAto)));
    await writeFile(destinoJson, buf);
  }
  const ato = JSON.parse(buf.toString('utf8'));
  await writeFile(path.join(DESTINO, `${base}.txt`), atoParaTexto(ato), 'utf8');

  const anexos = (ato.outrosSegmentos || []).filter((s) => s.arquivoBinario).map((s) => s.arquivoBinario);
  const pastaAnexos = path.join(DESTINO, `${base}-anexos`);
  const baixados = [];
  if (anexos.length) await mkdir(pastaAnexos, { recursive: true });
  for (const a of anexos) {
    // nomeArquivoBinario repete ("Anexo I.pdf" x2), entao prefixa o id.
    const nome = `${a.idArquivoBinario}-${a.nomeArquivoBinario}`.replace(/[\\/:*?"<>|]/g, '_');
    const alvo = path.join(pastaAnexos, nome);
    let b;
    if (existsSync(alvo) && !forcar) {
      b = await readFile(alvo);
    } else {
      ({ buf: b } = await buscar(rfbAnexoUrl(fonte.idAto, a.idArquivoBinario)));
      await writeFile(alvo, b);
    }
    baixados.push({ arquivo: path.join(`${base}-anexos`, nome), bytes: b.length, sha256: sha(b) });
  }
  return {
    bytes: buf.length,
    sha256: sha(buf),
    estado: 'ok',
    segmentos: (ato.outrosSegmentos || []).length,
    anexos: baixados,
  };
}

function manifesto(resultados, quando) {
  const l = [
    '# Fontes oficiais — manifesto',
    '',
    `Gerado por \`node scripts/baixar-fontes-oficiais.mjs\` em **${quando}**.`,
    '',
    'Os arquivos desta pasta **não vão pro git** (só este manifesto vai). Para repor:',
    'rode o script. Para saber se o órgão reeditou algum documento sem trocar a URL:',
    'rode com `--forcar` e compare o sha256 — hash diferente = documento novo, e o BRIEF',
    'que citava o antigo precisa ser reconferido.',
    '',
    '| id | assunto | documento | arquivo | bytes | sha256 (12) |',
    '|---|---|---|---|--:|---|',
  ];
  for (const r of resultados) {
    const hash = r.sha256 ? r.sha256.slice(0, 12) : '—';
    const bytes = r.bytes ? r.bytes.toLocaleString('pt-BR') : '—';
    const nome = r.estado.startsWith('FALHOU') ? `**${r.estado}**` : `\`${r.arquivo}\``;
    l.push(`| ${r.id} | ${r.assunto} | ${r.titulo} | ${nome} | ${bytes} | \`${hash}\` |`);
  }
  l.push('', '## URLs de origem', '');
  for (const r of resultados) {
    l.push(`- **${r.id}** — <${r.url || rfbAtoUrl(r.idAto)}>`);
  }
  const comAnexos = resultados.filter((r) => r.anexos?.length);
  if (comAnexos.length) {
    l.push('', '## Anexos binários dos atos da RFB', '');
    l.push('| ato | anexo | bytes | sha256 (12) |', '|---|---|--:|---|');
    for (const r of comAnexos) {
      for (const a of r.anexos) {
        l.push(
          `| ${r.id} | \`${a.arquivo.replace(/\\/g, '/')}\` | ${a.bytes.toLocaleString('pt-BR')} | \`${a.sha256.slice(0, 12)}\` |`,
        );
      }
    }
  }
  return l.join('\n') + '\n';
}

// O MANIFEST tem linhas, erratas e uma tabela escritas à mão (L-20261128-185203-e24b): quando ele já existe, só o que
// esta rodada baixou é atualizado, e só se o sha256 mudou. Linha nova entra no fim da tabela dela. Download que falhou
// não apaga a linha boa. Assunto, documento e o que vem depois do sha (errata) são preservados.
function atualizarManifesto(atual, resultados) {
  const fimDeLinha = atual.includes('\r\n') ? '\r\n' : '\n';
  const l = atual.split(/\r?\n/);
  const novo = manifesto(resultados, '').split('\n');
  const secao = (titulo) => {
    const ini = l.indexOf(titulo);
    if (ini < 0) return null;
    const prox = l.findIndex((x, i) => i > ini && x.startsWith('## '));
    return { ini, fim: prox < 0 ? l.length : prox };
  };
  // insere depois da última linha do trecho que casa; sem nenhuma, no fim dele
  const inserir = (ini, fim, casa, linha) => {
    let i = fim - 1;
    while (i > ini && !casa(l[i])) i--;
    if (i === ini) { i = fim - 1; while (i > ini && !l[i].trim()) i--; }
    l.splice(i + 1, 0, linha);
  };
  const trocar = (i, { bytes, sha256 }) => {
    const m = l[i].match(/^(.*) \| (?:[\d.]+|—) \| `([0-9a-f]+|—)`(.*) \|$/);
    if (!m) return console.log(`  linha fora do formato, atualize à mão: ${l[i].slice(0, 80)}`);
    if (m[2] !== sha256.slice(0, 12)) l[i] = `${m[1]} | ${bytes.toLocaleString('pt-BR')} | \`${sha256.slice(0, 12)}\`${m[3]} |`;
  };

  for (const r of resultados) {
    const fimDaTabela = secao('## Texto versionado nesta pasta')?.ini ?? secao('## URLs de origem')?.ini ?? l.length;
    const i = l.findIndex((x, n) => n < fimDaTabela && x.startsWith(`| ${r.id} |`));
    if (i < 0) inserir(0, fimDaTabela, (x) => x.startsWith('|'), novo.find((x) => x.startsWith(`| ${r.id} |`)));
    else if (r.sha256) trocar(i, r);

    const urls = secao('## URLs de origem');
    if (urls && !l.some((x) => x.startsWith(`- **${r.id}**`))) {
      inserir(urls.ini, urls.fim, (x) => x.startsWith('- **') || x.startsWith('  '), novo.find((x) => x.startsWith(`- **${r.id}**`)));
    }

    for (const a of r.anexos ?? []) {
      const nome = `\`${a.arquivo.replace(/\\/g, '/')}\``;
      const j = l.findIndex((x) => x.startsWith(`| ${r.id} | ${nome} |`));
      if (j >= 0) { trocar(j, a); continue; }
      const linha = novo.find((x) => x.startsWith(`| ${r.id} | ${nome} |`));
      let anexos = secao('## Anexos binários dos atos da RFB');
      if (!anexos) {
        l.push('## Anexos binários dos atos da RFB', '', '| ato | anexo | bytes | sha256 (12) |', '|---|---|--:|---|', '');
        anexos = secao('## Anexos binários dos atos da RFB');
      }
      inserir(anexos.ini, anexos.fim, (x) => x.startsWith('|'), linha);
    }
  }
  return l.join(fimDeLinha);
}

async function main() {
  const args = process.argv.slice(2);
  const forcar = args.includes('--forcar');
  const soArg = args.find((a) => a.startsWith('--so='));
  const alvo = soArg ? FONTES.filter((f) => f.id === soArg.slice(5)) : FONTES;

  await mkdir(DESTINO, { recursive: true });
  const resultados = [];
  for (const fonte of alvo) {
    process.stdout.write(`${fonte.id.padEnd(22)} ... `);
    try {
      const r =
        fonte.tipo === 'rfb-ato'
          ? await baixarAto(fonte, forcar)
          : await baixarArquivo(fonte, forcar);
      resultados.push({ ...fonte, ...r });
      const extra = r.anexos?.length ? ` +${r.anexos.length} anexos` : '';
      console.log(`${r.estado} (${kb(r.bytes)})${extra}`);
    } catch (err) {
      resultados.push({ ...fonte, estado: `FALHOU ${err.message}` });
      console.log(`FALHOU ${err.message}`);
    }
  }

  const quando = new Date().toISOString().slice(0, 10);
  const alvoManifesto = path.join(DESTINO, 'MANIFEST.md');
  const texto = existsSync(alvoManifesto)
    ? atualizarManifesto(await readFile(alvoManifesto, 'utf8'), resultados)
    : manifesto(resultados, quando);
  await writeFile(alvoManifesto, texto, 'utf8');

  const falhas = resultados.filter((r) => r.estado.startsWith('FALHOU'));
  console.log(`\n${resultados.length - falhas.length}/${resultados.length} ok — MANIFEST.md atualizado`);
  for (const f of falhas) console.log(`  FALHOU ${f.id}: ${f.estado} -> ${f.url || f.idAto}`);
  process.exitCode = falhas.length ? 1 : 0;
}

main();
