import { ErroValidacao } from '../../src/erros';
import { ENTIDADES, ehEntidade } from '../../src/modulos/cadastro/dominio/entidades';
import { cabeMaisUmaTurma } from '../../src/modulos/cadastro/dominio/vinculo';
import { data, inteiro } from '../../src/validacao';

describe('limite de 6 turmas por professor', () => {
  it.each([
    [[], true],
    [[1, 2, 3, 4, 5], true], // a 6ª cabe
    [[1, 2, 3, 4, 5, 6], false], // a 7ª não
  ])('com as turmas %j, cabe uma nova: %p', (turmas, cabe) => {
    expect(cabeMaisUmaTurma(turmas, 99)).toBe(cabe);
  });

  it('com 6 turmas ainda aceita outra disciplina em uma delas', () => {
    expect(cabeMaisUmaTurma([1, 2, 3, 4, 5, 6], 6)).toBe(true);
  });

  it('várias disciplinas na mesma turma contam como uma', () => {
    expect(cabeMaisUmaTurma([1, 1, 1, 2, 3, 4, 5], 99)).toBe(true);
  });
});

describe('validação dos cadastros', () => {
  const turma = { nome: '6º A', ano: 2025, turno: 'manha' };

  it.each(['manha', 'tarde'])('aceita o turno %s', (turno) => {
    expect(ENTIDADES.turmas({ ...turma, turno })).toMatchObject({ turno });
  });

  it.each(['noite', 'integral', 'Manha', '', undefined])('recusa o turno %p', (turno) => {
    expect(() => ENTIDADES.turmas({ ...turma, turno })).toThrow(/turno/);
  });

  it('a sala da turma é opcional: omitida não muda, vazia remove', () => {
    expect(ENTIDADES.turmas(turma)).not.toHaveProperty('sala_id');
    expect(ENTIDADES.turmas({ ...turma, salaId: '' })).toMatchObject({ sala_id: null });
    expect(ENTIDADES.turmas({ ...turma, salaId: 3 })).toMatchObject({ sala_id: 3 });
  });

  it.each([1999, 2101, 2025.5, 'ano'])('recusa o ano letivo %p', (ano) => {
    expect(() => ENTIDADES.turmas({ ...turma, ano })).toThrow(ErroValidacao);
  });

  it.each([1, 1000])('aceita sala com capacidade %p', (capacidade) => {
    expect(ENTIDADES.salas({ nome: 'Sala 1', capacidade })).toMatchObject({ capacidade });
  });

  it.each([0, 1001, -5])('recusa sala com capacidade %p', (capacidade) => {
    expect(() => ENTIDADES.salas({ nome: 'Sala 1', capacidade })).toThrow(ErroValidacao);
  });

  it('aluno: data de nascimento e responsável são opcionais, mas validados', () => {
    expect(ENTIDADES.alunos({ nome: 'Aluno' })).toEqual({ nome: 'Aluno', data_nascimento: null, responsavel: null });
    expect(() => ENTIDADES.alunos({ nome: 'Aluno', dataNascimento: '10/03/2014' })).toThrow(ErroValidacao);
  });

  it.each(['2025-02-29', '2025-13-01', '2025-1-1', '', 20250101])('recusa a data %p', (valor) => {
    expect(() => data(valor, 'data')).toThrow(ErroValidacao);
  });

  it('aceita 29 de fevereiro em ano bissexto', () => {
    expect(data('2024-02-29', 'data')).toBe('2024-02-29');
  });

  it('número inteiro aceita texto só com dígitos', () => {
    expect(inteiro('42', 'id')).toBe(42);
    for (const valor of ['4.2', '-1', 'abc', 0, null]) expect(() => inteiro(valor, 'id')).toThrow(ErroValidacao);
  });

  it('só os cadastros conhecidos existem', () => {
    expect(ehEntidade('alunos')).toBe(true);
    expect(ehEntidade('usuarios')).toBe(false);
    expect(ehEntidade('toString')).toBe(false);
  });
});
