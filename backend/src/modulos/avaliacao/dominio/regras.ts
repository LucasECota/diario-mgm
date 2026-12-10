// Segredo do módulo Avaliação: fórmula da nota, recuperação e mínimos (RN02, RN03; cenário C02).
// Cada bimestre vale 25 dos 100 pontos. As contas são feitas em centésimos para evitar erro de ponto flutuante.
import { ErroValidacao } from '../../../erros';

export const BIMESTRES = 4;
export const MAXIMO_BIMESTRE = 25;
export const MINIMO_BIMESTRE = 15; // 60% de 25
export const MINIMO_FINAL = 60;

export interface NotaBimestre {
  nota: number;
  recuperacao: number | null;
}

export type Situacao = 'em andamento' | 'aprovado' | 'reprovado';
/** Resultado que também considera a frequência no ano. */
export type SituacaoFinal = Situacao | 'reprovado por frequência';

export function validarNota(valor: unknown, campo = 'nota'): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 || valor > MAXIMO_BIMESTRE
    || Math.abs(valor * 100 - Math.round(valor * 100)) > 1e-9) {
    throw new ErroValidacao(`O campo ${campo} deve ser um número de 0 a ${MAXIMO_BIMESTRE}, com até 2 casas decimais.`);
  }
  return valor;
}

export function validarLancamento(nota: unknown, recuperacao: unknown): NotaBimestre {
  const n = validarNota(nota);
  if (recuperacao === undefined || recuperacao === null) return { nota: n, recuperacao: null };
  if (n >= MINIMO_BIMESTRE) {
    throw new ErroValidacao(`Só há recuperação para nota abaixo de ${MINIMO_BIMESTRE} no bimestre.`);
  }
  return { nota: n, recuperacao: validarNota(recuperacao, 'recuperação') };
}

/**
 * Quem tira 60% ou mais na recuperação fica com exatamente 60% no bimestre.
 * Quem tira menos fica com a maior entre a nota do bimestre e a da recuperação.
 */
export function notaDoBimestre({ nota, recuperacao }: NotaBimestre): number {
  if (nota >= MINIMO_BIMESTRE || recuperacao === null) return nota;
  if (recuperacao >= MINIMO_BIMESTRE) return MINIMO_BIMESTRE;
  return Math.max(nota, recuperacao);
}

/** Soma dos quatro bimestres; só a nota final é arredondada (0,5 ou mais sobe). null se faltar bimestre. */
export function notaFinal(notas: number[]): number | null {
  if (notas.length < BIMESTRES) return null;
  const centesimos = notas.reduce((soma, n) => soma + Math.round(n * 100), 0);
  return Math.round(centesimos / 100);
}

/** Situação em uma disciplina: decidida só pela nota. A frequência é do ano todo e não entra aqui. */
export function situacaoDaNota(final: number | null): Situacao {
  if (final === null) return 'em andamento';
  return final >= MINIMO_FINAL ? 'aprovado' : 'reprovado';
}

/** Resultado do aluno na disciplina juntando nota e frequência. Quem tem nota, mas faltou demais, reprova por frequência. */
export function situacao(final: number | null, atingeFrequencia: boolean | null): SituacaoFinal {
  const pelaNota = situacaoDaNota(final);
  if (pelaNota !== 'aprovado') return pelaNota;
  if (atingeFrequencia === null) return 'em andamento';
  return atingeFrequencia ? 'aprovado' : 'reprovado por frequência';
}

/**
 * Resultado do ano, dadas as notas finais das disciplinas (null para a incompleta):
 * reprovar por nota em uma basta; aprovado só quando passou em todas e tem a frequência mínima.
 */
export function situacaoNoAno(finais: (number | null)[], atingeFrequencia: boolean | null): SituacaoFinal {
  const situacoes = finais.map((final) => situacao(final, atingeFrequencia));
  if (situacoes.includes('reprovado')) return 'reprovado';
  if (situacoes.includes('reprovado por frequência')) return 'reprovado por frequência';
  return situacoes.length > 0 && situacoes.every((s) => s === 'aprovado') ? 'aprovado' : 'em andamento';
}

export const bimestreAbaixo = (nota: number) => nota < MINIMO_BIMESTRE;

/** Soma do ano, mesmo incompleta, e se ela está abaixo de 60% do que já foi distribuído. */
export function totalDoAno(notas: number[]): { total: number | null; abaixo: boolean } {
  if (notas.length === 0) return { total: null, abaixo: false };
  const final = notaFinal(notas);
  if (final !== null) return { total: final, abaixo: final < MINIMO_FINAL };
  const total = notas.reduce((soma, n) => soma + Math.round(n * 100), 0) / 100;
  return { total, abaixo: total < notas.length * MINIMO_BIMESTRE };
}
