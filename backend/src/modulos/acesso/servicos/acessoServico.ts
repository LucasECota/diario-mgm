// Segredo do módulo Acesso: como o acesso é verificado (token assinado com HMAC, com validade).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ErroConflito, ErroNaoAutenticado, ErroNaoEncontrado, ErroValidacao } from '../../../erros';
import { objeto } from '../../../validacao';
import { validarNovaConta, type Usuario } from '../dominio/usuario';
import type { UsuarioComSenha, UsuarioRepositorio } from '../repositorio/usuarioRepositorio';
import { conferir, gerarHash } from './senha';

const VALIDADE_MS = 8 * 60 * 60 * 1000;

const publico = ({ id, login, nome, papel }: UsuarioComSenha): Usuario => ({ id, login, nome, papel });

export class AcessoServico {
  constructor(
    private readonly repositorio: UsuarioRepositorio,
    private readonly segredo: string = process.env.SEGREDO_TOKEN || randomBytes(32).toString('hex'),
    private readonly agora: () => number = Date.now,
  ) {}

  private assinar(conteudo: string): string {
    return createHmac('sha256', this.segredo).update(conteudo).digest('base64url');
  }

  async entrar(entrada: unknown): Promise<{ token: string; usuario: Usuario }> {
    const e = objeto(entrada);
    const login = typeof e.login === 'string' ? e.login.trim().toLowerCase() : '';
    const senha = typeof e.senha === 'string' ? e.senha : '';
    const u = await this.repositorio.porLogin(login);
    if (!u || !u.ativo || !conferir(senha, u.senhaHash)) {
      throw new ErroNaoAutenticado('Login ou senha inválidos.');
    }
    const conteudo = `${u.id}.${this.agora() + VALIDADE_MS}`;
    return { token: `${conteudo}.${this.assinar(conteudo)}`, usuario: publico(u) };
  }

  async autenticar(token: string): Promise<Usuario> {
    const [id, expira, assinatura] = token.split('.');
    const esperada = Buffer.from(this.assinar(`${id}.${expira}`));
    const recebida = Buffer.from(assinatura ?? '');
    if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada) || Number(expira) < this.agora()) {
      throw new ErroNaoAutenticado('Sessão inválida ou expirada.');
    }
    const u = await this.repositorio.porId(Number(id));
    if (!u || !u.ativo) throw new ErroNaoAutenticado();
    return publico(u);
  }

  async criarConta(entrada: unknown): Promise<Usuario> {
    const nova = validarNovaConta(entrada);
    if (await this.repositorio.porLogin(nova.login)) throw new ErroConflito('Já existe uma conta com esse login.');
    return publico(await this.repositorio.inserir({ ...nova, senhaHash: gerarHash(nova.senha) }));
  }

  /** Cria a primeira conta de gestão, se o login ainda não existir. */
  async garantirGestao(login: string, senha: string): Promise<void> {
    if (!(await this.repositorio.porLogin(login.toLowerCase()))) {
      await this.criarConta({ login, senha, nome: 'Coordenação', papel: 'gestao' });
    }
  }

  async listarContas(): Promise<(Usuario & { ativo: boolean })[]> {
    return (await this.repositorio.listar()).map((u) => ({ ...publico(u), ativo: u.ativo }));
  }

  async definirAtivo(id: number, ativo: unknown, autor: Usuario): Promise<void> {
    if (typeof ativo !== 'boolean') throw new ErroValidacao('O campo ativo deve ser verdadeiro ou falso.');
    if (id === autor.id && !ativo) throw new ErroConflito('Você não pode inativar a própria conta.');
    if (!(await this.repositorio.definirAtivo(id, ativo))) throw new ErroNaoEncontrado();
  }
}
