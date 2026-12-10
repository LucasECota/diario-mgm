import { ErroValidacao } from '../../src/erros';
import { validarNovaConta, validarSenha } from '../../src/modulos/acesso/dominio/usuario';
import { conferir, gerarHash } from '../../src/modulos/acesso/servicos/senha';

describe('conta de acesso', () => {
  const conta = { nome: 'Pessoa Ficticia', login: 'pessoa.ficticia', senha: '123456', papel: 'professor' };

  it('guarda o login em minúsculas', () => {
    expect(validarNovaConta({ ...conta, login: '  Pessoa.Ficticia ' }).login).toBe('pessoa.ficticia');
  });

  it.each(['ab', 'com espaço', 'joão', 'a@b.com', '', 'a'.repeat(61)])('recusa o login %p', (login) => {
    expect(() => validarNovaConta({ ...conta, login })).toThrow(ErroValidacao);
  });

  it.each(['gestao', 'professor'])('aceita o papel %s', (papel) => {
    expect(validarNovaConta({ ...conta, papel }).papel).toBe(papel);
  });

  it('recusa outro papel', () => {
    expect(() => validarNovaConta({ ...conta, papel: 'admin' })).toThrow(/papel/);
  });

  it.each([6, 200])('aceita senha de %p caracteres', (n) => {
    expect(validarSenha('a'.repeat(n))).toHaveLength(n);
  });

  it.each(['a'.repeat(5), 'a'.repeat(201), '', 123456, undefined])('recusa a senha %p', (senha) => {
    expect(() => validarSenha(senha)).toThrow(ErroValidacao);
  });

  it('a senha é guardada com sal e só confere com a original', () => {
    const hash = gerarHash('senha-ficticia');
    expect(hash).not.toContain('senha-ficticia');
    expect(gerarHash('senha-ficticia')).not.toBe(hash);
    expect(conferir('senha-ficticia', hash)).toBe(true);
    expect(conferir('Senha-ficticia', hash)).toBe(false);
  });
});
