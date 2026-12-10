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

/** Baixa um arquivo protegido por login (o navegador não envia o token em um link comum). */
export async function baixar(caminho: string, nomeDoArquivo: string): Promise<void> {
  const resposta = await fetch(`/api${caminho}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!resposta.ok) {
    const dados = (await resposta.json().catch(() => undefined)) as { erro?: string } | undefined;
    throw new Error(dados?.erro ?? `Falha na requisição (${resposta.status}).`);
  }
  const endereco = URL.createObjectURL(await resposta.blob());
  const link = document.createElement('a');
  link.href = endereco;
  link.download = nomeDoArquivo;
  link.click();
  URL.revokeObjectURL(endereco);
}
