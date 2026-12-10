// Segredo do módulo Documentos: o layout do boletim (H05) e do histórico (H07).
// Os valores chegam prontos dos outros módulos: aqui nada é recalculado, para o PDF ser igual ao sistema.
import type { Situacao, SituacaoFinal } from '../../avaliacao/dominio/regras';
import type { CelulaPdf, DocumentoPdf, PaginaPdf } from './geradorPdf';

export interface Identificacao {
  nome: string;
  matricula: string;
  nascimento: string | null; // AAAA-MM-DD
  responsavel: string | null;
}

export interface Resultado {
  /** Soma do ano: a nota final ou, faltando bimestres, a soma parcial. null sem nenhuma nota. */
  total: number | null;
  parcial: boolean;
  abaixo: boolean;
  /** Situação na disciplina, decidida só pela nota. */
  situacao: Situacao;
}

export interface DisciplinaNoBoletim extends Resultado {
  disciplina: string;
  bimestres: ({ nota: number; abaixo: boolean } | null)[];
}

export interface FrequenciaAnual {
  diasRegistrados: number;
  faltas: number;
  percentual: number | null;
  abaixo: boolean;
}

export interface AlunoNoBoletim extends Identificacao {
  frequencia: FrequenciaAnual;
  disciplinas: DisciplinaNoBoletim[];
  resultado: SituacaoFinal;
}

export interface AnoNoHistorico {
  ano: number;
  turma: string;
  frequencia: FrequenciaAnual;
  disciplinas: (Resultado & { disciplina: string })[];
  resultado: SituacaoFinal;
}

/** O que não muda de um documento para outro. */
export interface Emissao {
  brasao: string;
  data: string; // DD/MM/AAAA
}

const INSTITUICAO = ['ESCOLA MUNICIPAL MURILLO GARCIA MOREIRA', 'Rio Piracicaba – Minas Gerais', 'Educando gerações e construindo histórias!'];
const ASSINATURAS = ['Direção', 'Secretaria escolar', 'Responsável pelo aluno'];

const numero = (n: number) => n.toLocaleString('pt-BR');
const dataBr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : 'Não informado');
const celula = (texto: string, alerta = false): CelulaPdf => ({ texto, alerta });
const resultado = (r: Resultado) =>
  celula(r.total === null ? '-' : `${numero(r.total)}${r.parcial ? '*' : ''}`, r.abaixo);
const percentual = (f: FrequenciaAnual) => celula(f.percentual === null ? '-' : `${numero(f.percentual)}%`, f.abaixo);

const RESULTADOS: Record<SituacaoFinal, string> = {
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  'reprovado por frequência': 'Reprovado por frequência',
  'em andamento': 'Em andamento',
};
const reprovou = (s: SituacaoFinal) => s === 'reprovado' || s === 'reprovado por frequência';
const situacaoEscrita = (s: SituacaoFinal) => celula(RESULTADOS[s], reprovou(s));

const identificacao = (a: Identificacao): [string, string][] => [
  ['Aluno(a)', a.nome],
  ['Matrícula', a.matricula],
  ['Data de nascimento', dataBr(a.nascimento)],
  ['Responsável', a.responsavel ?? 'Não informado'],
];

const documento = (titulo: string, emissao: Emissao, paginas: PaginaPdf[], assinaturas: string[]): DocumentoPdf => ({
  titulo,
  brasao: emissao.brasao,
  instituicao: INSTITUICAO,
  paginas,
  assinaturas,
  rodape: `Emitido em ${emissao.data} pelo sistema DiárioMGM. Dados fictícios para demonstração.`,
});

/** Um boletim por página. */
export function montarBoletim(turma: string, ano: number, turno: string, alunos: AlunoNoBoletim[], emissao: Emissao): DocumentoPdf {
  return documento('BOLETIM ESCOLAR', emissao, alunos.map((a) => ({
    campos: [...identificacao(a), ['Turma', turma], ['Turno', turno], ['Ano letivo', String(ano)]],
    tabela: [
      ['Componente curricular', '1º bim.', '2º bim.', '3º bim.', '4º bim.', 'Nota do ano', 'Situação'].map((t) => celula(t)),
      ...a.disciplinas.map((d) => [
        celula(d.disciplina),
        ...d.bimestres.map((b) => (b ? celula(numero(b.nota), b.abaixo) : celula('-'))),
        resultado(d),
        situacaoEscrita(d.situacao),
      ]),
    ],
    destaque: celula(`Resultado final: ${RESULTADOS[a.resultado]}`, reprovou(a.resultado)),
    observacoes: [
      `Frequência no ano: ${percentual(a.frequencia).texto} (${a.frequencia.faltas} falta(s) em ${a.frequencia.diasRegistrados} dias letivos registrados).`,
      'Cada bimestre vale 25 pontos. Para aprovação: 60 pontos no ano em cada componente e frequência mínima de 75%.',
      'A situação de cada componente considera só a nota; a frequência vale para o resultado final.',
      '* Soma parcial: ainda faltam notas de um ou mais bimestres. Valores em vermelho estão abaixo do mínimo.',
    ],
  })), ASSINATURAS);
}

/** Todos os anos do aluno na escola em uma tabela: disciplinas nas linhas, anos nas colunas. */
export function montarHistorico(aluno: Identificacao, anos: AnoNoHistorico[], emissao: Emissao): DocumentoPdf {
  const disciplinas = [...new Set(anos.flatMap((a) => a.disciplinas.map((d) => d.disciplina)))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  /** A nota com a situação escrita embaixo, para não depender só da cor. */
  const notaComSituacao = (d: Resultado): CelulaPdf => {
    if (d.total === null) return celula('-');
    return { ...resultado(d), detalhe: RESULTADOS[d.situacao], alerta: d.abaixo || reprovou(d.situacao) };
  };
  return documento('HISTÓRICO ESCOLAR', emissao, [{
    campos: [...identificacao(aluno), ['Período', `${anos[0].ano} a ${anos[anos.length - 1].ano}`]],
    tabela: [
      [celula('Componente curricular'), ...anos.map((a) => celula(`${a.ano}\n${a.turma}`))],
      ...disciplinas.map((nome) => [
        celula(nome),
        ...anos.map((a) => {
          const d = a.disciplinas.find((x) => x.disciplina === nome);
          return d ? notaComSituacao(d) : celula('-');
        }),
      ]),
      [celula('Frequência'), ...anos.map((a) => percentual(a.frequencia))],
      [celula('Resultado'), ...anos.map((a) => situacaoEscrita(a.resultado))],
    ],
    observacoes: [
      'Notas do ano em uma escala de 0 a 100. Para aprovação: 60 pontos em cada componente e frequência mínima de 75%.',
      'A situação de cada componente considera só a nota; a frequência vale para o resultado do ano.',
      '* Ano em andamento: soma parcial. Valores em vermelho estão abaixo do mínimo.',
    ],
  }], ASSINATURAS.slice(0, 2));
}
