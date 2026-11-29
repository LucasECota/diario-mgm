import { ErroValidacao } from '../../../erros';
import { objeto, inteiro } from '../../../validacao';

export const AULAS_POR_DIA = 10;

export interface Presenca {
  alunoId: number;
  presente: boolean;
}

/** A chamada é salva em um único envio: todos os alunos da turma, uma vez cada. */
export function validarPresencas(entrada: unknown, alunosDaTurma: number[]): Presenca[] {
  if (!Array.isArray(entrada)) throw new ErroValidacao('Envie a lista de presenças.');
  const presencas = entrada.map((item) => {
    const o = objeto(item);
    if (typeof o.presente !== 'boolean') throw new ErroValidacao('Marque presença ou falta para cada aluno.');
    return { alunoId: inteiro(o.alunoId, 'aluno'), presente: o.presente };
  });
  const enviados = new Set(presencas.map((p) => p.alunoId));
  if (alunosDaTurma.length === 0) throw new ErroValidacao('A turma não tem alunos matriculados.');
  if (enviados.size !== presencas.length || enviados.size !== alunosDaTurma.length
    || !alunosDaTurma.every((id) => enviados.has(id))) {
    throw new ErroValidacao('A chamada deve ter todos os alunos da turma, uma única vez.');
  }
  return presencas;
}

export function validarDataDaChamada(data: string, anoDaTurma: number, hoje: string): void {
  if (data > hoje) throw new ErroValidacao('Não é possível fazer chamada de uma data futura.');
  if (!data.startsWith(`${anoDaTurma}-`)) throw new ErroValidacao(`A data deve ser do ano letivo ${anoDaTurma}.`);
}
