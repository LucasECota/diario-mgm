import { ErroValidacao } from '../../src/erros';
import {
  bimestreAbaixo, notaDoBimestre, notaFinal, situacao, situacaoDaNota, situacaoNoAno, totalDoAno,
  validarLancamento, validarNota,
} from '../../src/modulos/avaliacao/dominio/regras';

describe('nota de um bimestre: de 0 a 25, com até 2 casas decimais', () => {
  // Partição válida e seus limites.
  it.each([0, 0.01, 12.5, 14.99, 15, 24.99, 25])('aceita %p', (nota) => {
    expect(validarNota(nota)).toBe(nota);
  });

  // Partições inválidas: abaixo, acima, casas demais e o que não é número.
  it.each([-0.01, -1, 25.01, 26, 100, 10.001, NaN, Infinity, '10', '', null, undefined, true])('rejeita %p', (nota) => {
    expect(() => validarNota(nota)).toThrow(ErroValidacao);
  });
});

describe('recuperação (RN03)', () => {
  it.each([undefined, null])('é opcional: %p vira nula', (recuperacao) => {
    expect(validarLancamento(10, recuperacao)).toEqual({ nota: 10, recuperacao: null });
  });

  it('é aceita para nota logo abaixo de 15', () => {
    expect(validarLancamento(14.99, 20)).toEqual({ nota: 14.99, recuperacao: 20 });
  });

  it.each([15, 15.01, 25])('é recusada para quem já tirou %p', (nota) => {
    expect(() => validarLancamento(nota, 20)).toThrow(/abaixo de 15/);
  });

  it.each([-1, 25.5, 'dez'])('precisa ser uma nota válida: %p', (recuperacao) => {
    expect(() => validarLancamento(10, recuperacao)).toThrow(/recuperação/);
  });

  it.each([
    // [nota, recuperação, nota que vale]
    [10, null, 10],
    [15, null, 15],
    [20, null, 20],
    [10, 15, 15], // exatamente o mínimo na recuperação
    [10, 25, 15], // acima do mínimo, fica com 15
    [0, 15, 15],
    [10, 14.99, 14.99], // abaixo do mínimo, fica com a maior
    [10, 12, 12],
    [12, 10, 12], // recuperação pior não derruba a nota
    [10, 0, 10],
  ])('nota %p com recuperação %p vale %p', (nota, recuperacao, esperada) => {
    expect(notaDoBimestre({ nota, recuperacao })).toBe(esperada);
  });

  it('bimestre fica abaixo da média só com menos de 15', () => {
    expect(bimestreAbaixo(14.99)).toBe(true);
    expect(bimestreAbaixo(15)).toBe(false);
  });
});

describe('nota final do ano', () => {
  it.each([0, 1, 2, 3])('é nula com %p bimestre(s) lançado(s)', (quantos) => {
    expect(notaFinal(Array(quantos).fill(25))).toBeNull();
  });

  it.each([
    [[15, 15, 15, 14.49], 59], // 59,49 desce
    [[15, 15, 15, 14.5], 60], // 59,50 sobe
    [[15, 15, 15, 15], 60],
    [[15, 15, 15, 14], 59],
    [[0, 0, 0, 0], 0],
    [[25, 25, 25, 25], 100],
  ])('a soma de %j é %p', (notas, final) => {
    expect(notaFinal(notas)).toBe(final);
  });

  it('só a soma é arredondada, sem erro de ponto flutuante', () => {
    expect(notaFinal([14.87, 14.87, 14.88, 14.88])).toBe(60); // 59,50
    expect(notaFinal([14.87, 14.87, 14.87, 14.88])).toBe(59); // 59,49
  });

  it('soma parcial compara com 60% do que já foi distribuído', () => {
    expect(totalDoAno([])).toEqual({ total: null, abaixo: false });
    expect(totalDoAno([15])).toEqual({ total: 15, abaixo: false });
    expect(totalDoAno([14.99])).toEqual({ total: 14.99, abaixo: true });
    expect(totalDoAno([20, 10])).toEqual({ total: 30, abaixo: false });
    expect(totalDoAno([14.1, 14.2, 14.3])).toEqual({ total: 42.6, abaixo: true });
    expect(totalDoAno([15, 15, 15, 14.5])).toEqual({ total: 60, abaixo: false });
    expect(totalDoAno([15, 15, 15, 14.49])).toEqual({ total: 59, abaixo: true });
  });
});

describe('situação na disciplina: só a nota decide', () => {
  it.each([
    [null, 'em andamento'],
    [0, 'reprovado'],
    [59, 'reprovado'],
    [60, 'aprovado'],
    [100, 'aprovado'],
  ])('nota final %p: %s', (final, esperada) => {
    expect(situacaoDaNota(final)).toBe(esperada);
  });
});

describe('situação juntando nota e frequência', () => {
  it.each([
    [60, true, 'aprovado'],
    [60, false, 'reprovado por frequência'],
    [100, false, 'reprovado por frequência'],
    [59, true, 'reprovado'],
    [59, false, 'reprovado'], // reprovou pela nota; a frequência não muda o motivo
    [59, null, 'reprovado'],
    [60, null, 'em andamento'], // sem nenhuma chamada ainda
    [null, true, 'em andamento'],
    [null, false, 'em andamento'], // a frequência só decide com a nota fechada
    [null, null, 'em andamento'],
  ])('nota %p, frequência suficiente %p: %s', (final, frequencia, esperada) => {
    expect(situacao(final, frequencia)).toBe(esperada);
  });
});

describe('resultado do ano', () => {
  it('caso da Tainá: passou em todas pela nota, mas com 50% de frequência reprova por frequência', () => {
    const notas = [89, 88, 76, 87, 83, 81, 60, 72];
    expect(notas.map(situacaoDaNota)).toEqual(notas.map(() => 'aprovado'));
    expect(situacaoNoAno(notas, false)).toBe('reprovado por frequência');
  });

  it.each([
    [[60, 70], true, 'aprovado'],
    [[59, 70], true, 'reprovado'],
    [[59, 70], false, 'reprovado'],
    [[59, null], true, 'reprovado'], // uma reprovação basta, mesmo com o resto em aberto
    [[70, null], true, 'em andamento'],
    [[70, null], false, 'reprovado por frequência'],
    [[null, null], false, 'em andamento'],
    [[70, 80], null, 'em andamento'],
    [[], true, 'em andamento'], // sem disciplina não há aprovação
  ])('notas %j, frequência suficiente %p: %s', (notas, frequencia, esperada) => {
    expect(situacaoNoAno(notas, frequencia)).toBe(esperada);
  });
});
