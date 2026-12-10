// Pedido de alteração de nota em período fechado (RN06). Fica em Avaliação porque aceitar o pedido
// grava a nota, e Histórico e auditoria não pode depender deste módulo.
import { ErroConflito, ErroPermissao, ErroValidacao } from '../../../erros';
import { objeto, texto } from '../../../validacao';
import type { Usuario } from '../../acesso/dominio/usuario';
import type { HistoricoServico } from '../../historico-auditoria/servicos/historicoServico';
import type { NotaRepositorio } from '../repositorio/notaRepositorio';
import type { AvaliacaoServico } from './avaliacaoServico';

export class LiberacaoServico {
  constructor(
    private readonly notas: NotaRepositorio,
    private readonly avaliacao: AvaliacaoServico,
    private readonly historico: HistoricoServico,
  ) {}

  /** O professor propõe a nova nota e justifica; nada muda até a gestão aceitar. */
  async pedir(usuario: Usuario, entrada: unknown) {
    if (usuario.papel !== 'professor') {
      throw new ErroPermissao('A coordenação não precisa pedir liberação: altere a nota com justificativa.');
    }
    const e = objeto(entrada);
    const motivo = texto(e.justificativa, 'justificativa', 500);
    const { chave, nova, ano } = await this.avaliacao.lerLancamento(usuario, e);
    const atual = await this.notas.atual(chave);
    if (atual && atual.nota === nova.nota && atual.recuperacao === nova.recuperacao) {
      throw new ErroConflito('A nota pedida é igual à que já está lançada.');
    }
    return this.historico.abrirPedido(ano, { ...chave, ...nova, usuarioId: usuario.id, motivo });
  }

  async listar(usuario: Usuario) {
    return this.comNotas(await this.historico.liberacoes(usuario));
  }

  async avisos(usuario: Usuario) {
    return this.comNotas(await this.historico.avisos(usuario));
  }

  /**
   * Aceitar grava a nota na mesma transação que marca o pedido; recusar exige o motivo e não mexe na nota.
   * Um pedido antigo (sem aluno) aceito apenas libera a edição por 48 horas.
   */
  async decidir(usuario: Usuario, id: number, entrada: unknown): Promise<void> {
    const e = objeto(entrada);
    if (typeof e.aceitar !== 'boolean') throw new ErroValidacao('O campo aceitar deve ser verdadeiro ou falso.');
    const aceitar = e.aceitar;
    const motivoRecusa = aceitar ? null : texto(e.motivo, 'motivo da recusa', 500);

    await this.historico.transacao(async (trx) => {
      const pedido = await this.historico.pedidoPendente(id, trx);
      let anterior = null;
      if (pedido.alunoId !== null) {
        const chave = {
          alunoId: pedido.alunoId, turmaId: pedido.turmaId, disciplinaId: pedido.disciplinaId, bimestre: pedido.bimestre,
        };
        if (aceitar) {
          await this.avaliacao.exigirMatriculado(chave);
          const nova = { nota: pedido.nota!, recuperacao: pedido.recuperacao };
          anterior = await this.avaliacao.gravar(usuario, chave, nova, pedido.motivo, trx);
        } else {
          anterior = await this.notas.buscar(chave, trx);
        }
      }
      await this.historico.registrarDecisao(usuario, id, {
        situacao: aceitar ? 'aprovada' : 'recusada', motivoRecusa, anterior: anterior ?? null,
      }, trx);
    });
  }

  /** Enquanto o pedido está pendente, "anterior" é a nota que vale agora; depois, a que valia na decisão. */
  private comNotas(pedidos: Awaited<ReturnType<HistoricoServico['liberacoes']>>) {
    return Promise.all(pedidos.map(async (p) => {
      if (p.situacao !== 'pendente' || p.alunoId === null) return p;
      const atual = await this.notas.atual({ ...p, alunoId: p.alunoId });
      return { ...p, notaAnterior: atual?.nota ?? null, recuperacaoAnterior: atual?.recuperacao ?? null };
    }));
  }
}
