// Segredo do módulo Documentos: o layout do boletim (H05). Os valores chegam prontos
// dos outros módulos: aqui nada é recalculado, para o PDF ser igual ao sistema.
import type { DocumentoPdf } from './geradorPdf';

export interface DisciplinaNoBoletim {
  disciplina: string;
  /** Nota válida de cada um dos quatro bimestres; null se ainda não lançada. */
  bimestres: (number | null)[];
  notaFinal: number | null;
  situacao: string;
}

export interface AlunoNoBoletim {
  nome: string;
  faltas: number;
  /** null enquanto não houver chamada. */
  frequencia: number | null;
  disciplinas: DisciplinaNoBoletim[];
}

const numero = (n: number | null) => (n === null ? '-' : n.toLocaleString('pt-BR'));

/** Um boletim por página. */
export function montarBoletim(turma: string, ano: number, alunos: AlunoNoBoletim[]): DocumentoPdf {
  return {
    titulo: 'Boletim escolar',
    paginas: alunos.map((a) => ({
      informacoes: [
        'Escola Municipal Murillo Garcia Moreira',
        `Aluno: ${a.nome}`,
        `Turma: ${turma}    Ano letivo: ${ano}`,
        `Faltas no ano (dias): ${a.faltas}    Frequência: ${a.frequencia === null ? '-' : `${numero(a.frequencia)}%`}`,
      ],
      tabela: [
        ['Disciplina', '1º bim.', '2º bim.', '3º bim.', '4º bim.', 'Final', 'Situação'],
        ...a.disciplinas.map((d) => [d.disciplina, ...d.bimestres.map(numero), numero(d.notaFinal), d.situacao]),
      ],
    })),
  };
}
