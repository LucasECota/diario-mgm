import path from 'node:path';
import type { DocumentoPdf, GeradorPdf, PaginaPdf } from '../dominio/geradorPdf';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfmake = require('pdfmake');

const PASTA_FONTES = path.join(path.dirname(require.resolve('pdfmake/package.json')), 'fonts', 'Roboto');
const fonte = (arquivo: string) => path.join(PASTA_FONTES, arquivo);

pdfmake.setFonts({
  Roboto: {
    normal: fonte('Roboto-Regular.ttf'),
    bold: fonte('Roboto-Medium.ttf'),
    italics: fonte('Roboto-Italic.ttf'),
    bolditalics: fonte('Roboto-MediumItalic.ttf'),
  },
});
// O PDF só pode ler as próprias fontes e nunca busca nada na internet.
pdfmake.setLocalAccessPolicy((arquivo: string) => path.resolve(arquivo).startsWith(PASTA_FONTES));
pdfmake.setUrlAccessPolicy?.(() => false);

const AZUL = '#10397a';
const AZUL_CLARO = '#eef4fd';
const LINHA = '#9fb3d6';
const VERMELHO = '#a4161a';
const LARGURA_UTIL = 515;

const bordas = { hLineColor: () => LINHA, vLineColor: () => LINHA, hLineWidth: () => 0.6, vLineWidth: () => 0.6 };

function cabecalho(doc: DocumentoPdf) {
  const [nome, ...resto] = doc.instituicao;
  return [
    {
      columns: [
        { image: doc.brasao, width: 68 },
        {
          width: '*',
          stack: [
            { text: nome, fontSize: 13.5, bold: true, color: AZUL },
            ...resto.map((t, i) => ({ text: t, fontSize: 9, italics: i === resto.length - 1, margin: [0, 2, 0, 0] })),
          ],
          alignment: 'center',
          margin: [0, 10, 68, 0],
        },
      ],
    },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: LARGURA_UTIL, y2: 0, lineWidth: 2, lineColor: AZUL }], margin: [0, 8, 0, 12] },
    { text: doc.titulo, fontSize: 15, bold: true, color: AZUL, alignment: 'center', characterSpacing: 1.5, margin: [0, 0, 0, 12] },
  ];
}

/** Os campos de identificação em um quadro de duas colunas. */
function quadro(campos: PaginaPdf['campos']) {
  const celula = (c?: [string, string]) =>
    c ? { stack: [{ text: c[0].toUpperCase(), fontSize: 7, color: '#515d73' }, { text: c[1], bold: true }] } : { text: '' };
  const linhas = Array.from({ length: Math.ceil(campos.length / 2) }, (_, i) => [celula(campos[2 * i]), celula(campos[2 * i + 1])]);
  return { table: { widths: ['*', '*'], body: linhas }, layout: bordas };
}

function tabela(linhas: PaginaPdf['tabela']) {
  // Com células de duas linhas a tabela cresce: o respiro diminui para o documento caber em uma página.
  const respiro = linhas.some((l) => l.some((c) => c.detalhe)) ? 1 : 3;
  return {
    margin: [0, 14, 0, 0],
    table: {
      headerRows: 1,
      widths: ['*', ...linhas[0].slice(1).map(() => 'auto')],
      body: linhas.map((linha, n) => linha.map((c, i) => ({
        text: c.detalhe ? [c.texto, { text: `\n${c.detalhe}`, fontSize: 7.5 }] : c.texto,
        bold: n === 0 || c.alerta,
        color: n === 0 ? '#ffffff' : c.alerta ? VERMELHO : undefined,
        fillColor: n === 0 ? AZUL : n % 2 === 0 ? AZUL_CLARO : undefined,
        alignment: i === 0 ? 'left' : 'center',
        margin: [2, respiro, 2, respiro],
      }))),
    },
    layout: bordas,
  };
}

const destaque = ({ texto, alerta }: NonNullable<PaginaPdf['destaque']>) => ({
  margin: [0, 10, 0, 0],
  table: {
    widths: ['*'],
    body: [[{ text: texto, fontSize: 12.5, bold: true, color: alerta ? VERMELHO : AZUL, alignment: 'center', margin: [0, 4, 0, 4] }]],
  },
  layout: bordas,
});

const assinaturas = (nomes: string[]) => ({
  margin: [0, 55, 0, 0],
  columnGap: 24,
  columns: nomes.map((nome) => ({
    width: '*',
    stack: [
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: (LARGURA_UTIL - 24 * (nomes.length - 1)) / nomes.length, y2: 0, lineWidth: 0.6 }] },
      { text: nome, alignment: 'center', fontSize: 8.5, margin: [0, 4, 0, 0] },
    ],
  })),
});

/** Adaptador do pdfmake para a interface GeradorPdf. Só este arquivo conhece a biblioteca. */
export class GeradorPdfMake implements GeradorPdf {
  gerar(documento: DocumentoPdf): Promise<Buffer> {
    return pdfmake.createPdf({
      pageSize: 'A4',
      pageMargins: [40, 36, 40, 50],
      info: { title: documento.titulo },
      defaultStyle: { font: 'Roboto', fontSize: 9.5, color: '#172033' },
      footer: { text: documento.rodape, alignment: 'center', fontSize: 7.5, color: '#515d73', margin: [40, 18, 40, 0] },
      content: documento.paginas.map((pagina, i) => ({
        ...(i > 0 && { pageBreak: 'before' }),
        stack: [
          ...cabecalho(documento),
          quadro(pagina.campos),
          tabela(pagina.tabela),
          ...(pagina.destaque ? [destaque(pagina.destaque)] : []),
          ...pagina.observacoes.map((o, n) => ({ text: o, fontSize: 8.5, margin: [0, n === 0 ? 10 : 2, 0, 0] })),
          assinaturas(documento.assinaturas),
        ],
      })),
    }).getBuffer();
  }
}
