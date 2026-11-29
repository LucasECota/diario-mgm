// Interface do módulo Histórico e auditoria: registrarAlteracao e controle de período fechado.
import { ErroConflito, ErroNaoEncontrado, ErroPermissao, ErroValidacao } from '../../../erros';
import { inteiro, objeto, texto } from '../../../validacao';
import type { CadastroServico } from '../../cadastro/servicos/cadastroServico';
import { BIMESTRES, liberacaoVale, type Alteracao } from '../dominio/periodo';
import type { ChaveLiberacao, HistoricoRepositorio, Transacao } from '../repositorio/historicoRepositorio';

export type { Transacao };

/** O que este módulo precisa saber de quem está agindo (sem depender do módulo Acesso). */
export interface Autor {
  id: number;
  login: string;
  nome: string;
  papel: 'gestao' | 'professor';
}

export class HistoricoServico {
  constructor(
    private readonly repositorio: HistoricoRepositorio,
    private readonly cadastro: CadastroServico,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  /** ADR-003: a auditoria é gravada na mesma transação da alteração. */
  registrarAlteracao(alteracoes: Alteracao[], trx: Transacao) {
    return this.repositorio.inserirAuditoria(alteracoes, trx);
  }

  transacao<T>(operacao: (trx: Transacao) => Promise<T>): Promise<T> {
    return this.repositorio.transacao(operacao);
  }

  alteracoesDe(tabela: string, registroId: string) {
    return this.repositorio.listarAuditoria(tabela, registroId);
  }

  async periodos(ano: number) {
    const gravados = await this.repositorio.listarPeriodos(ano);
    return Array.from({ length: BIMESTRES }, (_, i) => ({
      bimestre: i + 1,
      fechado: gravados.some((p) => p.bimestre === i + 1 && p.fechado),
    }));
  }

  async definirPeriodo(usuario: Autor, entrada: unknown) {
    const e = objeto(entrada);
    const ano = inteiro(e.ano, 'ano', 2000, 2100);
    const bimestre = inteiro(e.bimestre, 'bimestre', 1, BIMESTRES);
    if (typeof e.fechado !== 'boolean') throw new ErroValidacao('O campo fechado deve ser verdadeiro ou falso.');
    const fechado = e.fechado;
    const anterior = await this.repositorio.periodoFechado(ano, bimestre);
    await this.transacao(async (trx) => {
      await this.repositorio.definirPeriodo(ano, bimestre, fechado, trx);
      await this.registrarAlteracao([{
        tabela: 'periodos', registroId: `${ano}-${bimestre}`, campo: 'fechado', valorAnterior: String(anterior),
        valorNovo: String(fechado), autor: usuario.login, justificativa: null,
      }], trx);
    });
  }

  /**
   * RN06: em período fechado, toda alteração exige justificativa. O professor
   * também precisa de liberação aprovada pela gestão e ainda válida.
   * Devolve a justificativa a gravar na auditoria.
   */
  async exigirPodeAlterar(usuario: Autor, ano: number, chave: Omit<ChaveLiberacao, 'usuarioId'>,
    justificativa: unknown): Promise<string | null> {
    const informada = typeof justificativa === 'string' && justificativa.trim() ? texto(justificativa, 'justificativa', 500) : null;
    if (!(await this.repositorio.periodoFechado(ano, chave.bimestre))) return informada;
    if (usuario.papel !== 'gestao') {
      const liberacao = await this.repositorio.ultimaLiberacao({ ...chave, usuarioId: usuario.id });
      if (!liberacao || !liberacaoVale(liberacao.situacao, liberacao.decididaEm, this.agora())) {
        throw new ErroPermissao('Período fechado: peça a liberação à coordenação.');
      }
    }
    if (!informada) throw new ErroValidacao('Alterar um período fechado exige justificativa.');
    return informada;
  }

  async solicitarLiberacao(usuario: Autor, entrada: unknown) {
    const e = objeto(entrada);
    const chave = {
      usuarioId: usuario.id,
      turmaId: inteiro(e.turmaId, 'turma'),
      disciplinaId: inteiro(e.disciplinaId, 'disciplina'),
      bimestre: inteiro(e.bimestre, 'bimestre', 1, BIMESTRES),
    };
    const motivo = texto(e.motivo, 'motivo', 500);
    await this.cadastro.exigirAtuacao(usuario, chave.turmaId, chave.disciplinaId);
    const turma = await this.cadastro.buscar('turmas', chave.turmaId);
    if (!(await this.repositorio.periodoFechado(turma.ano as number, chave.bimestre))) {
      throw new ErroConflito('Esse período está aberto; não precisa de liberação.');
    }
    if ((await this.repositorio.ultimaLiberacao(chave))?.situacao === 'pendente') {
      throw new ErroConflito('Já existe um pedido pendente para essa turma, disciplina e bimestre.');
    }
    return { id: await this.repositorio.inserirLiberacao(chave, motivo) };
  }

  liberacoes(usuario: Autor) {
    return this.repositorio.listarLiberacoes(usuario.papel === 'gestao' ? undefined : usuario.id);
  }

  /** Só sai da lista: uma liberação aprovada continua valendo até o fim do prazo. */
  async removerLiberacao(usuario: Autor, id: number) {
    await this.transacao(async (trx) => {
      if (!(await this.repositorio.removerLiberacao(id, trx))) {
        throw new ErroNaoEncontrado('Pedido inexistente, pendente ou já removido.');
      }
      await this.registrarAlteracao([{
        tabela: 'liberacoes', registroId: String(id), campo: 'removida', valorAnterior: 'false',
        valorNovo: 'true', autor: usuario.login, justificativa: null,
      }], trx);
    });
  }

  async decidirLiberacao(usuario: Autor, id: number, aprovar: unknown) {
    if (typeof aprovar !== 'boolean') throw new ErroValidacao('O campo aprovar deve ser verdadeiro ou falso.');
    const ok = await this.repositorio.decidirLiberacao(id, aprovar ? 'aprovada' : 'recusada', usuario.id, this.agora());
    if (!ok) throw new ErroNaoEncontrado('Pedido inexistente ou já decidido.');
  }
}
