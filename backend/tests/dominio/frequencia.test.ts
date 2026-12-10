import { ErroValidacao } from '../../src/erros';
import { validarDataDaChamada, validarPresencas } from '../../src/modulos/frequencia/dominio/chamada';
import { calcularFrequencia } from '../../src/modulos/frequencia/dominio/frequencia';

/** Um registro por dia: os primeiros `presentes` com presença, o resto com falta. */
const dias = (presentes: number, total: number) => Array.from({ length: total }, (_, i) => ({
  data: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10),
  presente: i < presentes,
}));

describe('frequência (RN01)', () => {
  it('sem chamada não há percentual nem decisão', () => {
    expect(calcularFrequencia([])).toMatchObject({ diasRegistrados: 0, faltas: 0, percentual: null, atingeMinimo: null });
  });

  it.each([
    [3, 4, 75, true], // exatamente o mínimo
    [150, 200, 75, true],
    [149, 200, 74.5, false], // um dia abaixo
    [2, 3, 66.67, false],
    [4, 8, 50, false],
    [1, 1, 100, true],
    [0, 1, 0, false],
  ])('%p presenças em %p dias = %p%%, atinge o mínimo: %p', (presentes, total, percentual, atinge) => {
    expect(calcularFrequencia(dias(presentes, total))).toMatchObject({
      diasRegistrados: total, diasPresentes: presentes, faltas: total - presentes, percentual, atingeMinimo: atinge,
    });
  });

  it('a decisão não usa o percentual arredondado', () => {
    // 14999/20000 = 74,995%, que arredondado vira 75
    const f = calcularFrequencia(dias(14999, 20000));
    expect(f.percentual).toBe(75);
    expect(f.atingeMinimo).toBe(false);
  });

  it.each([
    [[true, false, false]],
    [[false, false, true]],
    [[false, true, false]],
  ])('presença em qualquer chamada do dia conta o dia: %j', (chamadas) => {
    const f = calcularFrequencia(chamadas.map((presente) => ({ data: '2025-03-10', presente })));
    expect(f).toMatchObject({ diasRegistrados: 1, diasPresentes: 1, faltas: 0 });
  });

  it('faltar a todas as aulas do dia é uma falta só', () => {
    const f = calcularFrequencia([false, false, false].map((presente) => ({ data: '2025-03-10', presente })));
    expect(f).toMatchObject({ diasRegistrados: 1, diasPresentes: 0, faltas: 1 });
  });

  it('o aluno pode faltar até 50 dos 200 dias letivos', () => {
    expect(calcularFrequencia([]).faltasPermitidasNoAno).toBe(50);
  });
});

describe('validação da chamada', () => {
  const turma = [1, 2];
  const completa = [{ alunoId: 1, presente: true }, { alunoId: 2, presente: false }];

  it('aceita todos os alunos, uma vez cada, em qualquer ordem', () => {
    expect(validarPresencas(completa, turma)).toEqual(completa);
    expect(validarPresencas([...completa].reverse(), turma)).toHaveLength(2);
  });

  it.each([
    ['falta um aluno', [completa[0]]],
    ['aluno repetido', [completa[0], completa[0]]],
    ['repetido além dos dois', [...completa, completa[0]]],
    ['aluno de outra turma', [completa[0], { alunoId: 9, presente: true }]],
    ['aluno a mais', [...completa, { alunoId: 3, presente: true }]],
    ['sem marcar presença ou falta', [completa[0], { alunoId: 2 }]],
    ['presença como texto', [completa[0], { alunoId: 2, presente: 'sim' }]],
    ['item que não é objeto', [completa[0], 2]],
    ['lista vazia', []],
    ['não é lista', 'todos'],
  ])('recusa quando %s', (_caso, entrada) => {
    expect(() => validarPresencas(entrada, turma)).toThrow(ErroValidacao);
  });

  it('recusa turma sem alunos', () => {
    expect(() => validarPresencas([], [])).toThrow(/não tem alunos/);
  });

  it('aceita a data de hoje e datas passadas do ano da turma', () => {
    expect(() => validarDataDaChamada('2025-06-10', 2025, '2025-06-10')).not.toThrow();
    expect(() => validarDataDaChamada('2025-01-01', 2025, '2025-06-10')).not.toThrow();
  });

  it('recusa o dia de amanhã e datas de outro ano', () => {
    expect(() => validarDataDaChamada('2025-06-11', 2025, '2025-06-10')).toThrow(/futura/);
    expect(() => validarDataDaChamada('2024-12-31', 2025, '2025-06-10')).toThrow(/ano letivo 2025/);
  });
});
