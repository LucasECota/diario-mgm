// Erros de aplicação compartilhados. Fica fora dos módulos para não criar dependência entre eles.

export class ErroAplicacao extends Error {
  constructor(mensagem: string, readonly status: number) {
    super(mensagem);
    this.name = new.target.name;
  }
}

export class ErroValidacao extends ErroAplicacao {
  constructor(mensagem: string) {
    super(mensagem, 400);
  }
}

export class ErroNaoAutenticado extends ErroAplicacao {
  constructor(mensagem = 'É preciso entrar no sistema.') {
    super(mensagem, 401);
  }
}

export class ErroPermissao extends ErroAplicacao {
  constructor(mensagem = 'Seu perfil não permite essa ação.') {
    super(mensagem, 403);
  }
}

export class ErroNaoEncontrado extends ErroAplicacao {
  constructor(mensagem = 'Registro não encontrado.') {
    super(mensagem, 404);
  }
}

export class ErroConflito extends ErroAplicacao {
  constructor(mensagem: string) {
    super(mensagem, 409);
  }
}
