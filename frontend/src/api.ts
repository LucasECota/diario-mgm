export type Papel = 'gestao' | 'professor';
export interface Usuario { id: number; login: string; nome: string; papel: Papel }
export interface Registro { id: number; nome: string; ativo: boolean; [campo: string]: unknown }
export interface Vinculo {
  id: number; turmaId: number; disciplinaId: number; professorId: number;
  turma: string; ano: number; disciplina: string; professor: string;
}

let token = sessionStorage.getItem('token');

export function definirToken(novo: string | null) {
  token = novo;
  if (novo) sessionStorage.setItem('token', novo);
  else sessionStorage.removeItem('token');
}

export const temToken = () => Boolean(token);

export async function api<T = void>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const resposta = await fetch(`/api${caminho}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const dados = await resposta.json().catch(() => undefined);
  if (!resposta.ok) {
    throw new Error((dados as { erro?: string } | undefined)?.erro ?? `Falha na requisição (${resposta.status}).`);
  }
  return dados as T;
}
