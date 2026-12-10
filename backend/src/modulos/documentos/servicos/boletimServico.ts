// Interface do módulo Documentos: gerarBoletim (H05).
import { ErroNaoEncontrado, ErroValidacao } from '../../../erros';
import type { AvaliacaoServico } from '../../avaliacao/servicos/avaliacaoServico';
import type { CadastroServico } from '../../cadastro/servicos/cadastroServico';
import { montarBoletim, type AlunoNoBoletim } from '../dominio/boletim';
import type { GeradorPdf } from '../dominio/geradorPdf';

/** O que este módulo precisa saber de quem pede (sem depender do módulo Acesso). */
export interface Solicitante {
  id: number;
  login: string;
  nome: string;
  papel: 'gestao' | 'professor';
}

export class BoletimServico {
  constructor(
    private readonly cadastro: CadastroServico,
    private readonly avaliacao: AvaliacaoServico,
    private readonly gerador: GeradorPdf,
  ) {}

  /** Boletim de um aluno ou, sem alunoId, da turma toda. */
  async gerarBoletim(usuario: Solicitante, turmaId: number, alunoId?: number): Promise<Buffer> {
    const turma = await this.cadastro.buscar('turmas', turmaId);
    const vinculos = (await this.cadastro.vinculosDe(usuario)).filter((v) => v.turmaId === turmaId);
    if (vinculos.length === 0) throw new ErroValidacao('A turma não tem disciplinas com professor vinculado.');

    const alunos = new Map<number, AlunoNoBoletim>();
    for (const vinculo of vinculos) {
      for (const linha of await this.avaliacao.quadroDaTurma(usuario, turmaId, vinculo.disciplinaId)) {
        if (alunoId !== undefined && linha.alunoId !== alunoId) continue;
        const aluno = alunos.get(linha.alunoId) ?? {
          nome: linha.nome, faltas: linha.frequencia.faltas, frequencia: linha.frequencia.percentual, disciplinas: [],
        };
        aluno.disciplinas.push({
          disciplina: vinculo.disciplina,
          bimestres: [1, 2, 3, 4].map((n) => linha.bimestres.find((b) => b.bimestre === n)?.valida ?? null),
          notaFinal: linha.notaFinal,
          situacao: linha.situacao,
        });
        alunos.set(linha.alunoId, aluno);
      }
    }
    if (alunos.size === 0) throw new ErroNaoEncontrado('Nenhum aluno encontrado nessa turma.');
    return this.gerador.gerar(montarBoletim(turma.nome as string, turma.ano as number, [...alunos.values()]));
  }
}
