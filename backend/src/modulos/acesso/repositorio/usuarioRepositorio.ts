import type { Knex } from 'knex';
import type { Papel, Usuario } from '../dominio/usuario';

export interface UsuarioComSenha extends Usuario {
  senhaHash: string;
  ativo: boolean;
}

const paraUsuario = (l: any): UsuarioComSenha => ({
  id: l.id, login: l.login, nome: l.nome, papel: l.papel as Papel, senhaHash: l.senha_hash, ativo: l.ativo,
});

export class UsuarioRepositorio {
  constructor(private readonly db: Knex) {}

  async porLogin(login: string): Promise<UsuarioComSenha | undefined> {
    const l = await this.db('usuarios').where({ login }).first();
    return l && paraUsuario(l);
  }

  async porId(id: number): Promise<UsuarioComSenha | undefined> {
    const l = await this.db('usuarios').where({ id }).first();
    return l && paraUsuario(l);
  }

  async listar(): Promise<UsuarioComSenha[]> {
    return (await this.db('usuarios').orderBy('nome')).map(paraUsuario);
  }

  async inserir(u: { login: string; nome: string; papel: Papel; senhaHash: string }): Promise<UsuarioComSenha> {
    const [l] = await this.db('usuarios')
      .insert({ login: u.login, nome: u.nome, papel: u.papel, senha_hash: u.senhaHash })
      .returning('*');
    return paraUsuario(l);
  }

  async definirAtivo(id: number, ativo: boolean): Promise<boolean> {
    return (await this.db('usuarios').where({ id }).update({ ativo })) > 0;
  }

  /** Busca a conta travando a linha até o fim da transação. */
  async bloquear(id: number, trx: unknown): Promise<UsuarioComSenha | undefined> {
    const l = await (trx as Knex)('usuarios').where({ id }).forUpdate().first();
    return l && paraUsuario(l);
  }

  async excluir(id: number, trx: unknown): Promise<void> {
    await (trx as Knex)('usuarios').where({ id }).delete();
  }
}
