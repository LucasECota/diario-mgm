import path from 'node:path';
import type { DocumentoPdf, GeradorPdf } from '../dominio/geradorPdf';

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

/** Adaptador do pdfmake para a interface GeradorPdf. Só este arquivo conhece a biblioteca. */
export class GeradorPdfMake implements GeradorPdf {
  gerar(documento: DocumentoPdf): Promise<Buffer> {
    return pdfmake.createPdf({
      pageSize: 'A4',
      info: { title: documento.titulo },
      defaultStyle: { font: 'Roboto', fontSize: 10 },
      content: documento.paginas.flatMap((pagina, i) => [
        { text: documento.titulo, fontSize: 18, bold: true, margin: [0, 0, 0, 8], ...(i > 0 && { pageBreak: 'before' }) },
        ...pagina.informacoes.map((linha) => ({ text: linha, margin: [0, 0, 0, 2] })),
        {
          margin: [0, 12, 0, 0],
          table: {
            headerRows: 1,
            widths: ['*', ...pagina.tabela[0].slice(1).map(() => 'auto')],
            body: pagina.tabela.map((linha, n) => linha.map((texto) => ({ text: texto, bold: n === 0 }))),
          },
        },
      ]),
    }).getBuffer();
  }
}
