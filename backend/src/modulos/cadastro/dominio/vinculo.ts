// Regra de domínio dos vínculos (quem leciona o quê em cada turma).

/** Várias disciplinas na mesma turma contam como uma turma só. */
export const MAXIMO_DE_TURMAS_POR_PROFESSOR = 6;

/** Diz se o professor, com essas turmas no ano letivo, ainda pode receber um vínculo na turma indicada. */
export const cabeMaisUmaTurma = (turmasDoAno: number[], turmaId: number): boolean =>
  turmasDoAno.includes(turmaId) || new Set(turmasDoAno).size < MAXIMO_DE_TURMAS_POR_PROFESSOR;
