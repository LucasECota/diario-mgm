// Domínio do módulo Acesso: papéis e dados de uma conta.
import { ErroValidacao } from '../../../erros';
import { objeto, texto } from '../../../validacao';

/** 'gestao' é o perfil do coordenador. */
export type Papel = 'gestao' | 'professor';

export interface Usuario {
  id: number;
  login: string;
  nome: string;
  papel: Papel;
}

export interface NovaConta {
  login: string;
  nome: string;
  senha: string;
  papel: Papel;
}

export const TAMANHO_MINIMO_SENHA = 8;

export function validarSenha(valor: unknown): string {
  if (typeof valor !== 'string' || valor.length < TAMANHO_MINIMO_SENHA || valor.length > 200) {
    throw new ErroValidacao(`A senha deve ter entre ${TAMANHO_MINIMO_SENHA} e 200 caracteres.`);
  }
  return valor;
}

export function validarNovaConta(entrada: unknown): NovaConta {
  const e = objeto(entrada);
  const login = texto(e.login, 'login', 60).toLowerCase();
  if (!/^[a-z0-9._-]{3,60}$/.test(login)) {
    throw new ErroValidacao('O login deve ter ao menos 3 caracteres: letras, números, ponto, hífen ou sublinhado.');
  }
  if (e.papel !== 'gestao' && e.papel !== 'professor') {
    throw new ErroValidacao('O papel deve ser gestao ou professor.');
  }
  return { login, nome: texto(e.nome, 'nome'), senha: validarSenha(e.senha), papel: e.papel };
}
