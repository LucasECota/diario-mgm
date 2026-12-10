// Interface do módulo Frequência: registrarChamada e frequenciaDoAluno.
import { ErroConflito, ErroNaoEncontrado, ErroPermissao, ErroValidacao } from '../../../erros';
import { data, inteiro, objeto, texto } from '../../../validacao';
import type { Usuario } from '../../acesso/dominio/usuario';
import type { CadastroServico } from '../../cadastro/servicos/cadastroServico';
import type { HistoricoServico } from '../../historico-auditoria/servicos/historicoServico';
import { AULAS_POR_DIA, validarDataDaChamada, validarPresencas } from '../dominio/chamada';
import { calcularFrequencia, type Frequencia } from '../dominio/frequencia';
import type { FrequenciaRepositorio } from '../repositorio/frequenciaRepositorio';

const rotulo = (presente: boolean) => (presente ? 'presente' : 'falta');

/** Data de hoje no fuso da escola. */
export const hojeNaEscola = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export class FrequenciaServico {
  constructor(
    private readonly repositorio: FrequenciaRepositorio,
    private readonly cadastro: CadastroServico,
    private readonly historico: HistoricoServico,
    private readonly hoje: () => string = hojeNaEscola,
  ) {}

  /** Cada professor faz a chamada da própria aula. */
  async registrarChamada(usuario: Usuario, entrada: unknown): Promise<{ id: number }> {
    if (usuario.papel !== 'professor') throw new ErroPermissao('A chamada é feita pelo professor da aula.');
    const e = objeto(entrada);
    const turmaId = inteiro(e.turmaId, 'turma');
    const disciplinaId = inteiro(e.disciplinaId, 'disciplina');
    const informada = e.aula === undefined ? null : inteiro(e.aula, 'aula', 1, AULAS_POR_DIA);
    const dia = data(e.data, 'data');
    const { professorId } = await this.cadastro.exigirAtuacao(usuario, turmaId, disciplinaId);
    const turma = await this.cadastro.buscar('turmas', turmaId);
    validarDataDaChamada(dia, turma.ano as number, this.hoje());
    const alunos = await this.cadastro.listarTurma(turmaId);
    const presencas = validarPresencas(e.presencas, alunos.map((a) => a.id));
    const doDia = await this.repositorio.listarAulas(turmaId, disciplinaId);
    if (doDia.some((a) => a.data === dia)) {
      throw new ErroConflito('Já existe uma chamada dessa turma nesse dia. Para mudar, peça a correção à coordenação.');
    }
    const numero = informada ?? await this.proximaAula(turmaId, dia);
    if (await this.repositorio.aulaNoHorario(turmaId, dia, numero)) {
      throw new ErroConflito('Já existe chamada para essa turma nessa data e aula.');
    }
    return this.historico.transacao(async (trx) => {
      const id = await this.repositorio.inserirAula({ turmaId, disciplinaId, professorId, data: dia, numero }, trx);
      await this.repositorio.salvarPresencas(id, presencas, trx);
      await this.historico.registrarAlteracao(presencas.map((p) => ({
        tabela: 'presencas', registroId: `${id}-${p.alunoId}`, campo: 'presente', valorAnterior: null,
        valorNovo: rotulo(p.presente), autor: usuario.login, justificativa: null,
      })), trx);
      return { id };
    });
  }

  /** O número da aula é interno: a chamada entra no primeiro horário livre da turma (outras disciplinas usam os demais). */
  private async proximaAula(turmaId: number, dia: string): Promise<number> {
    for (let numero = 1; numero <= AULAS_POR_DIA; numero += 1) {
      if (!(await this.repositorio.aulaNoHorario(turmaId, dia, numero))) return numero;
    }
    throw new ErroConflito(`Essa turma já tem ${AULAS_POR_DIA} chamadas nesse dia.`);
  }

  /** Corrigir uma chamada salva exige o perfil de gestão e fica registrado. */
  async corrigirChamada(usuario: Usuario, aulaId: number, entrada: unknown): Promise<void> {
    if (usuario.papel !== 'gestao') throw new ErroPermissao('Somente a gestão corrige uma chamada salva.');
    const e = objeto(entrada);
    const justificativa = texto(e.justificativa, 'justificativa', 500);
    const aula = await this.repositorio.buscarAula(aulaId);
    if (!aula) throw new ErroNaoEncontrado('Chamada não encontrada.');
    const registrados = await this.repositorio.presencasDaAula(aulaId);
    const novas = validarPresencas(e.presencas, registrados.map((p) => p.alunoId));
    const antes = new Map(registrados.map((p) => [p.alunoId, p.presente]));
    const mudaram = novas.filter((p) => antes.get(p.alunoId) !== p.presente);
    if (mudaram.length === 0) throw new ErroValidacao('Nenhuma presença foi alterada.');
    await this.historico.transacao(async (trx) => {
      await this.repositorio.salvarPresencas(aulaId, mudaram, trx);
      await this.historico.registrarAlteracao(mudaram.map((p) => ({
        tabela: 'presencas', registroId: `${aulaId}-${p.alunoId}`, campo: 'presente',
        valorAnterior: rotulo(antes.get(p.alunoId)!), valorNovo: rotulo(p.presente),
        autor: usuario.login, justificativa,
      })), trx);
    });
  }

  async chamadas(usuario: Usuario, turmaId: number, disciplinaId: number) {
    await this.cadastro.exigirAtuacao(usuario, turmaId, disciplinaId);
    return this.repositorio.listarAulas(turmaId, disciplinaId);
  }

  async chamada(usuario: Usuario, aulaId: number) {
    const aula = await this.repositorio.buscarAula(aulaId);
    if (!aula) throw new ErroNaoEncontrado('Chamada não encontrada.');
    await this.cadastro.exigirAtuacao(usuario, aula.turmaId, aula.disciplinaId);
    return { ...aula, presencas: await this.repositorio.presencasDaAula(aulaId) };
  }

  async frequenciaDoAluno(alunoId: number, ano: number): Promise<Frequencia> {
    return calcularFrequencia(await this.repositorio.presencasDoAluno(alunoId, ano));
  }
}
