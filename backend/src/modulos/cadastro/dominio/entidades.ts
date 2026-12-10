// Campos e validação dos cadastros da H01. Registro com histórico não é apagado, só inativado.
import { ErroValidacao } from '../../../erros';
import { data, inteiro, objeto, texto } from '../../../validacao';
import { validarNovoAluno } from './aluno';

export const TURNOS = ['manha', 'tarde', 'noite'] as const;

type Dados = Record<string, string | number | null>;

const opcional = <T>(valor: unknown, validar: (v: unknown) => T): T | null =>
  valor === undefined || valor === null || valor === '' ? null : validar(valor);

export const ENTIDADES = {
  alunos: (e: unknown): Dados => {
    const o = objeto(e);
    return {
      nome: validarNovoAluno(o).nome,
      data_nascimento: opcional(o.dataNascimento, (v) => data(v, 'data de nascimento')),
      responsavel: opcional(o.responsavel, (v) => texto(v, 'responsável')),
    };
  },
  professores: (e: unknown): Dados => {
    const o = objeto(e);
    return {
      nome: texto(o.nome, 'nome'),
      usuario_id: opcional(o.usuarioId, (v) => inteiro(v, 'conta de usuário')),
      disciplina_id: opcional(o.disciplinaId, (v) => inteiro(v, 'disciplina')),
    };
  },
  turmas: (e: unknown): Dados => {
    const o = objeto(e);
    const turno = TURNOS.find((t) => t === o.turno);
    if (!turno) throw new ErroValidacao(`O turno deve ser um de: ${TURNOS.join(', ')}.`);
    const dados: Dados = { nome: texto(o.nome, 'nome', 60), ano: inteiro(o.ano, 'ano letivo', 2000, 2100), turno };
    // A sala é opcional: omitida, a edição mantém a atual; nula ou vazia, a turma fica sem sala.
    if (o.salaId !== undefined) dados.sala_id = opcional(o.salaId, (v) => inteiro(v, 'sala'));
    return dados;
  },
  disciplinas: (e: unknown): Dados => ({ nome: texto(objeto(e).nome, 'nome', 100) }),
  salas: (e: unknown): Dados => {
    const o = objeto(e);
    return { nome: texto(o.nome, 'nome', 60), capacidade: inteiro(o.capacidade, 'capacidade', 1, 1000) };
  },
} satisfies Record<string, (e: unknown) => Dados>;

export type Entidade = keyof typeof ENTIDADES;

export const ehEntidade = (nome: string): nome is Entidade => Object.hasOwn(ENTIDADES, nome);
