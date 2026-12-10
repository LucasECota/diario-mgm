import { liberacaoVale } from '../../src/modulos/historico-auditoria/dominio/periodo';

describe('liberação de período fechado (RN06): vale por 48 horas', () => {
  const decisao = new Date('2025-06-10T12:00:00Z');
  const depois = (ms: number) => new Date(decisao.getTime() + ms);
  const HORA = 60 * 60 * 1000;

  it.each([
    [0, true],
    [47 * HORA, true],
    [48 * HORA, true], // limite
    [48 * HORA + 1, false],
    [72 * HORA, false],
  ])('%p ms depois da aprovação: %p', (ms, vale) => {
    expect(liberacaoVale('aprovada', decisao, depois(ms))).toBe(vale);
  });

  it.each(['pendente', 'recusada'] as const)('pedido %s não libera nada', (situacao) => {
    expect(liberacaoVale(situacao, decisao, decisao)).toBe(false);
  });

  it('aprovada sem data de decisão não vale', () => {
    expect(liberacaoVale('aprovada', null, decisao)).toBe(false);
  });
});
