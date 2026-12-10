// Interface do módulo Avaliação: lancarNota e situação da turma.
import { ErroPermissao, ErroValidacao } from '../../../erros';
import { inteiro, objeto } from '../../../validacao';
import type { Usuario } from '../../acesso/dominio/usuario';
import type { CadastroServico } from '../../cadastro/servicos/cadastroServico';
import type { FrequenciaServico } from '../../frequencia/servicos/frequenciaServico';
import type { HistoricoServico, Transacao } from '../../historico-auditoria/servicos/historicoServico';
import {
  BIMESTRES, bimestreAbaixo, notaDoBimestre, notaFinal, situacao, situacaoDaNota, situacaoNoAno, totalDoAno, validarLancamento,
  type NotaBimestre,
} from '../dominio/regras';
import type { ChaveNota, NotaRepositorio } from '../repositorio/notaRepositorio';

const comoTexto = (n: number | null | undefined) => (n === null || n === undefined ? null : String(n));

export class AvaliacaoServico {
  constructor(
    private readonly repositorio: NotaRepositorio,
    private readonly cadastro: CadastroServico,
    private readonly frequencia: FrequenciaServico,
    private readonly historico: HistoricoServico,
  ) {}

  /** Professor lança só nas próprias turmas e disciplinas; a gestão, em todas. */
  async lancarNota(usuario: Usuario, entrada: unknown): Promise<void> {
    const e = objeto(entrada);
    const { chave, nova, ano } = await this.lerLancamento(usuario, e);
    const justificativa = await this.historico.exigirPodeAlterar(usuario, ano, chave, e.justificativa);
    await this.historico.transacao((trx) => this.gravar(usuario, chave, nova, justificativa, trx));
  }

  /** Valida a nota informada e confere se o usuário atua na turma e se o aluno está nela. */
  async lerLancamento(usuario: Usuario, e: Record<string, unknown>) {
    const chave = {
      alunoId: inteiro(e.alunoId, 'aluno'),
      turmaId: inteiro(e.turmaId, 'turma'),
      disciplinaId: inteiro(e.disciplinaId, 'disciplina'),
      bimestre: inteiro(e.bimestre, 'bimestre', 1, BIMESTRES),
    };
    const nova = validarLancamento(e.nota, e.recuperacao);
    await this.cadastro.exigirAtuacao(usuario, chave.turmaId, chave.disciplinaId);
    const turma = await this.cadastro.buscar('turmas', chave.turmaId);
    await this.exigirMatriculado(chave);
    return { chave, nova, ano: turma.ano as number };
  }

  async exigirMatriculado({ alunoId, turmaId }: ChaveNota): Promise<void> {
    const alunos = await this.cadastro.listarTurma(turmaId);
    if (!alunos.some((a) => a.id === alunoId)) throw new ErroValidacao('O aluno não está matriculado nessa turma.');
  }

  /** Grava a nota e a auditoria dentro da transação recebida. Devolve a nota que valia antes. */
  async gravar(autor: Usuario, chave: ChaveNota, nova: NotaBimestre, justificativa: string | null, trx: Transacao) {
    const anterior = await this.repositorio.buscar(chave, trx);
    const id = await this.repositorio.salvar(chave, nova, trx);
    const alteracoes = (['nota', 'recuperacao'] as const)
      .filter((campo) => (anterior?.[campo] ?? null) !== nova[campo])
      .map((campo) => ({
        tabela: 'notas', registroId: String(id), campo, valorAnterior: comoTexto(anterior?.[campo]),
        valorNovo: comoTexto(nova[campo]), autor: autor.login, justificativa,
      }));
    await this.historico.registrarAlteracao(alteracoes, trx);
    return anterior;
  }

  async quadroDaTurma(usuario: Usuario, turmaId: number, disciplinaId: number) {
    await this.cadastro.exigirAtuacao(usuario, turmaId, disciplinaId);
    const turma = await this.cadastro.buscar('turmas', turmaId);
    const ano = turma.ano as number;
    const gravadas = await this.repositorio.listar(turmaId, disciplinaId);
    const alunos = await this.cadastro.listarTurma(turmaId);
    return Promise.all(alunos.map(async (aluno) => {
      const bimestres = gravadas
        .filter((n) => n.alunoId === aluno.id)
        .map((n) => {
          const valida = notaDoBimestre(n);
          return { bimestre: n.bimestre, nota: n.nota, recuperacao: n.recuperacao, valida, abaixo: bimestreAbaixo(valida) };
        });
      const final = notaFinal(bimestres.map((b) => b.valida));
      const frequencia = await this.frequencia.frequenciaDoAluno(aluno.id, ano);
      return {
        alunoId: aluno.id, nome: aluno.nome, bimestres, notaFinal: final, frequencia,
        situacaoDaNota: situacaoDaNota(final),
        situacao: situacao(final, frequencia.atingeMinimo),
        ...totalDoAno(bimestres.map((b) => b.valida)),
      };
    }));
  }

  /** A turma em todas as disciplinas a que o usuário tem acesso, com o resultado do ano de cada aluno. */
  async anoDaTurma(usuario: Usuario, turmaId: number) {
    const vinculos = (await this.cadastro.vinculosDe(usuario)).filter((v) => v.turmaId === turmaId);
    if (vinculos.length === 0 && usuario.papel !== 'gestao') throw new ErroPermissao('Essa turma não é sua.');
    const quadros = await Promise.all(vinculos.map(async (v) => ({
      disciplinaId: v.disciplinaId,
      linhas: await this.quadroDaTurma(usuario, turmaId, v.disciplinaId),
    })));
    // Todos os quadros trazem os mesmos alunos: os matriculados na turma.
    return (quadros[0]?.linhas ?? []).map(({ alunoId, nome, frequencia }) => {
      const porDisciplina = Object.fromEntries(
        quadros.map((q) => [q.disciplinaId, q.linhas.find((l) => l.alunoId === alunoId)!]),
      );
      const finais = Object.values(porDisciplina).map((l) => l.notaFinal);
      return { alunoId, nome, frequencia, porDisciplina, situacaoNoAno: situacaoNoAno(finais, frequencia.atingeMinimo) };
    });
  }
}
