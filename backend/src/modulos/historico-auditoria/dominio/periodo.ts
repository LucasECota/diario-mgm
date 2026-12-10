// Períodos (bimestres) e liberação para alterar período fechado (RN06).

export const BIMESTRES = 4;
export const VALIDADE_LIBERACAO_HORAS = 48;

export type SituacaoLiberacao = 'pendente' | 'aprovada' | 'recusada';

/** Nota como foi (ou como se pede que fique). */
export interface ValorDaNota {
  nota: number;
  recuperacao: number | null;
}

export interface Alteracao {
  tabela: string;
  registroId: string;
  campo: string;
  valorAnterior: string | null;
  valorNovo: string | null;
  autor: string;
  justificativa: string | null;
}

export function liberacaoVale(situacao: SituacaoLiberacao, decididaEm: Date | null, agora: Date): boolean {
  if (situacao !== 'aprovada' || !decididaEm) return false;
  return agora.getTime() - decididaEm.getTime() <= VALIDADE_LIBERACAO_HORAS * 60 * 60 * 1000;
}
