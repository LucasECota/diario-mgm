// Exclusão de cadastros feitos por engano. Só sai do banco o que não tem histórico (RN06, RN07);
// para o resto existe a inativação. Cada exclusão fica registrada na auditoria.
import { ErroConflito, ErroNaoEncontrado } from '../../../erros';
import type { Entidade } from '../../cadastro/dominio/entidades';
import type { CadastroRepositorio, Registro } from '../../cadastro/repositorio/cadastroRepositorio';
import type { Alteracao } from '../dominio/periodo';
import type { HistoricoRepositorio, Transacao } from '../repositorio/historicoRepositorio';
import type { Autor } from './historicoServico';

// O que este módulo precisa de Avaliação, Frequência e Acesso, sem importá-los: app.ts entrega.
export interface UsoEmNotas {
  temNotas(filtro: { alunoId: number } | { turmaId: number } | { disciplinaId: number }, trx: Transacao): Promise<boolean>;
}
export interface UsoEmFrequencia {
  temPresencas(alunoId: number, trx: Transacao): Promise<boolean>;
  temAulas(filtro: { turmaId: number } | { disciplinaId: number } | { professorId: number }, trx: Transacao): Promise<boolean>;
}
export interface Contas {
  bloquear(id: number, trx: Transacao): Promise<{ id: number; login: string; nome: string; papel: string } | undefined>;
  excluir(id: number, trx: Transacao): Promise<void>;
}

export class ExclusaoServico {
  constructor(
    private readonly historico: HistoricoRepositorio,
    private readonly cadastro: CadastroRepositorio,
    private readonly notas: UsoEmNotas,
    private readonly frequencia: UsoEmFrequencia,
    private readonly contas: Contas,
    /** Login da primeira conta de coordenação, que a API recria sempre que sobe. */
    private readonly loginInicial?: string,
  ) {}

  excluirCadastro(entidade: Entidade, id: number, autor: Autor): Promise<void> {
    return this.historico.transacao(async (trx) => {
      const registro = await this.cadastro.bloquear(entidade, id, trx);
      if (!registro) throw new ErroNaoEncontrado();
      const apagadas = await this.apagar[entidade](registro, trx, autor);
      await this.cadastro.excluir(entidade, id, trx);
      // A conta do professor só pode sair depois do cadastro que aponta para ela.
      for (const conta of apagadas) await this.contas.excluir(conta.id, trx);
      await this.historico.inserirAuditoria([
        registroDeExclusao(entidade, id, String(registro.nome), autor),
        ...apagadas.map((c) => registroDeExclusao('usuarios', c.id, `${c.nome} (${c.login})`, autor)),
      ], trx);
    });
  }

  /** Conta sem cadastro de professor: coordenadores e contas avulsas. */
  excluirConta(id: number, autor: Autor): Promise<void> {
    return this.historico.transacao(async (trx) => {
      const conta = await this.contas.bloquear(id, trx);
      if (!conta) throw new ErroNaoEncontrado();
      if (conta.id === autor.id) throw new ErroConflito('Você não pode excluir a própria conta.');
      if (conta.login === this.loginInicial) {
        throw new ErroConflito(`"${conta.nome}" é a conta inicial do sistema, recriada sempre que ele é reiniciado. Use Desativar.`);
      }
      if (await this.cadastro.contaDeProfessor(id, trx)) {
        throw new ErroConflito('Essa conta é de um professor cadastrado: exclua pelo cadastro dele.');
      }
      if (await this.historico.contaTemHistorico(id, conta.login, trx)) {
        throw recusa(conta.nome, 'a conta já tem ações registradas no sistema', 'Desativar');
      }
      await this.contas.excluir(id, trx);
      await this.historico.inserirAuditoria([registroDeExclusao('usuarios', id, `${conta.nome} (${conta.login})`, autor)], trx);
    });
  }

  /**
   * Para cada cadastro: recusa se houver histórico e apaga o que só existe por causa dele.
   * Devolve as contas de acesso que devem sair junto.
   */
  private readonly apagar: Record<Entidade, (r: Registro, trx: Transacao, autor: Autor) => Promise<{ id: number; login: string; nome: string }[]>> = {
    alunos: async (aluno, trx) => {
      const filtro = { alunoId: aluno.id };
      if ((await this.notas.temNotas(filtro, trx)) || (await this.frequencia.temPresencas(aluno.id, trx))
        || (await this.historico.temLiberacoes(filtro, trx))) {
        throw recusa(aluno.nome, 'o aluno já tem notas, presenças ou pedidos de liberação', 'Inativar');
      }
      // Uma matrícula é a do próprio cadastro; mais de uma já é a trajetória do aluno na escola.
      if ((await this.cadastro.contarMatriculas(filtro, trx)) > 1) {
        throw recusa(aluno.nome, 'o aluno tem matrículas em mais de um ano letivo', 'Inativar');
      }
      await this.cadastro.excluirMatriculas(aluno.id, trx);
      return [];
    },
    professores: async (professor, trx, autor) => {
      if (await this.frequencia.temAulas({ professorId: professor.id }, trx)) {
        throw recusa(professor.nome, 'o professor já tem chamadas registradas', 'Desativar');
      }
      const conta = professor.usuarioId ? await this.contas.bloquear(professor.usuarioId as number, trx) : undefined;
      // Se o cadastro estiver ligado a uma conta de coordenação, ela fica.
      const sai = conta && conta.papel === 'professor' && conta.id !== autor.id ? conta : undefined;
      if (sai && (await this.historico.contaTemHistorico(sai.id, sai.login, trx))) {
        throw recusa(professor.nome, 'o professor já tem ações registradas no sistema (notas ou pedidos de liberação)', 'Desativar');
      }
      await this.cadastro.excluirVinculos({ professorId: professor.id }, trx);
      return sai ? [sai] : [];
    },
    turmas: async (turma, trx) => {
      const filtro = { turmaId: turma.id };
      if ((await this.cadastro.contarMatriculas(filtro, trx)) > 0 || (await this.frequencia.temAulas(filtro, trx))
        || (await this.notas.temNotas(filtro, trx)) || (await this.historico.temLiberacoes(filtro, trx))) {
        throw recusa(turma.nome, 'a turma já tem alunos matriculados, chamadas, notas ou pedidos de liberação', 'Inativar');
      }
      await this.cadastro.excluirVinculos(filtro, trx);
      return [];
    },
    disciplinas: async (disciplina, trx) => {
      const filtro = { disciplinaId: disciplina.id };
      if ((await this.cadastro.disciplinaEmUso(disciplina.id, trx)) || (await this.frequencia.temAulas(filtro, trx))
        || (await this.notas.temNotas(filtro, trx)) || (await this.historico.temLiberacoes(filtro, trx))) {
        throw recusa(disciplina.nome, 'a disciplina já foi usada por professores, turmas, chamadas ou notas', 'Inativar');
      }
      return [];
    },
    salas: async (sala, trx) => {
      if (await this.cadastro.salaEmUso(sala.id, trx)) throw recusa(sala.nome, 'há turma usando essa sala', 'Inativar');
      return [];
    },
  };
}

const recusa = (nome: unknown, motivo: string, alternativa: 'Inativar' | 'Desativar') =>
  new ErroConflito(`Não é possível excluir "${String(nome)}": ${motivo}, e o histórico não é apagado. Use ${alternativa}.`);

const registroDeExclusao = (tabela: string, id: number, descricao: string, autor: Autor): Alteracao => ({
  tabela, registroId: String(id), campo: 'excluido', valorAnterior: descricao, valorNovo: null,
  autor: autor.login, justificativa: null,
});
