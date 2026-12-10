// Interface do módulo Documentos: gerarBoletim (H05) e gerarHistorico (H07).
import { ErroNaoEncontrado, ErroValidacao } from '../../../erros';
import { situacaoNoAno } from '../../avaliacao/dominio/regras';
import type { AvaliacaoServico } from '../../avaliacao/servicos/avaliacaoServico';
import type { CadastroServico } from '../../cadastro/servicos/cadastroServico';
import type { FrequenciaServico } from '../../frequencia/servicos/frequenciaServico';
import {
  montarBoletim, montarHistorico, type AlunoNoBoletim, type AnoNoHistorico, type Emissao,
  type FrequenciaAnual, type Identificacao,
} from '../dominio/boletim';
import type { GeradorPdf } from '../dominio/geradorPdf';
import { BRASAO } from './brasao';

/** O que este módulo precisa saber de quem pede (sem depender do módulo Acesso). */
export interface Solicitante {
  id: number;
  login: string;
  nome: string;
  papel: 'gestao' | 'professor';
}

const TURNOS: Record<string, string> = { manha: 'Manhã', tarde: 'Tarde' };

const emissao = (): Emissao => ({
  brasao: BRASAO,
  data: new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date()),
});

export class BoletimServico {
  constructor(
    private readonly cadastro: CadastroServico,
    private readonly avaliacao: AvaliacaoServico,
    private readonly frequencia: FrequenciaServico,
    private readonly gerador: GeradorPdf,
  ) {}

  private async identificacao(alunoId: number, primeiroAno: number): Promise<Identificacao> {
    const a = await this.cadastro.buscar('alunos', alunoId);
    return {
      nome: a.nome as string,
      matricula: `${primeiroAno}${String(alunoId).padStart(5, '0')}`,
      nascimento: (a.dataNascimento as string | null) ?? null,
      responsavel: (a.responsavel as string | null) ?? null,
    };
  }

  private async frequenciaDoAno(alunoId: number, ano: number): Promise<FrequenciaAnual> {
    const f = await this.frequencia.frequenciaDoAluno(alunoId, ano);
    return { diasRegistrados: f.diasRegistrados, faltas: f.faltas, percentual: f.percentual, abaixo: f.atingeMinimo === false };
  }

  /** Disciplinas da turma e o desempenho de cada aluno nelas. */
  private async quadros(usuario: Solicitante, turmaId: number) {
    const vinculos = (await this.cadastro.vinculosDe(usuario)).filter((v) => v.turmaId === turmaId);
    return Promise.all(vinculos.map(async (v) => ({
      disciplina: v.disciplina,
      alunos: await this.avaliacao.quadroDaTurma(usuario, turmaId, v.disciplinaId),
    })));
  }

  /** Boletim de um aluno ou, sem alunoId, da turma toda. */
  async gerarBoletim(usuario: Solicitante, turmaId: number, alunoId?: number): Promise<Buffer> {
    const turma = await this.cadastro.buscar('turmas', turmaId);
    const ano = turma.ano as number;
    const quadros = await this.quadros(usuario, turmaId);
    if (quadros.length === 0) throw new ErroValidacao('A turma não tem disciplinas com professor vinculado.');
    const matriculados = (await this.cadastro.listarTurma(turmaId)).filter((a) => alunoId === undefined || a.id === alunoId);
    if (matriculados.length === 0) throw new ErroNaoEncontrado('Nenhum aluno encontrado nessa turma.');

    const alunos: AlunoNoBoletim[] = [];
    for (const { id } of matriculados) {
      const [primeira] = await this.cadastro.matriculasDoAluno(id);
      const linhas = quadros.map((q) => ({ disciplina: q.disciplina, ...q.alunos.find((l) => l.alunoId === id)! }));
      alunos.push({
        ...(await this.identificacao(id, primeira.ano)),
        frequencia: await this.frequenciaDoAno(id, ano),
        resultado: situacaoNoAno(linhas.map((l) => l.notaFinal), linhas[0].frequencia.atingeMinimo),
        disciplinas: linhas.map((linha) => {
          return {
            disciplina: linha.disciplina,
            bimestres: [1, 2, 3, 4].map((n) => {
              const b = linha.bimestres.find((x) => x.bimestre === n);
              return b ? { nota: b.valida, abaixo: b.abaixo } : null;
            }),
            total: linha.total, parcial: linha.notaFinal === null, abaixo: linha.abaixo, situacao: linha.situacaoDaNota,
          };
        }),
      });
    }
    return this.gerador.gerar(montarBoletim(turma.nome as string, ano, TURNOS[turma.turno as string] ?? '', alunos, emissao()));
  }

  /** H07: todos os anos em que o aluno esteve matriculado. */
  async gerarHistorico(usuario: Solicitante, alunoId: number): Promise<Buffer> {
    await this.cadastro.buscar('alunos', alunoId);
    const matriculas = await this.cadastro.matriculasDoAluno(alunoId);
    if (matriculas.length === 0) throw new ErroNaoEncontrado('O aluno ainda não tem matrícula em nenhum ano.');

    const anos: AnoNoHistorico[] = [];
    for (const m of matriculas) {
      const linhas = (await this.quadros(usuario, m.turmaId)).flatMap((q) => {
        const l = q.alunos.find((x) => x.alunoId === alunoId);
        return l ? [{ disciplina: q.disciplina, ...l }] : [];
      });
      anos.push({
        ano: m.ano,
        turma: m.turma,
        frequencia: await this.frequenciaDoAno(alunoId, m.ano),
        resultado: situacaoNoAno(linhas.map((l) => l.notaFinal), linhas[0]?.frequencia.atingeMinimo ?? null),
        disciplinas: linhas.map((l) => ({
          disciplina: l.disciplina, total: l.total, parcial: l.notaFinal === null, abaixo: l.abaixo, situacao: l.situacaoDaNota,
        })),
      });
    }
    return this.gerador.gerar(montarHistorico(await this.identificacao(alunoId, matriculas[0].ano), anos, emissao()));
  }
}
