import knex from 'knex';
import { criarAcesso, criarApp } from './app';
import { configAplicacao } from './config';

const porta = Number(process.env.PORT ?? 3000);
const db = knex(configAplicacao());

async function main(): Promise<void> {
  const acesso = criarAcesso(db);
  // Primeira conta de coordenação, criada a partir do ambiente (nunca versionar senha real).
  const { GESTAO_LOGIN, GESTAO_SENHA } = process.env;
  if (GESTAO_LOGIN && GESTAO_SENHA) await acesso.garantirGestao(GESTAO_LOGIN, GESTAO_SENHA);
  criarApp(db, acesso).listen(porta, () => {
    console.log(`API do DiárioMGM ouvindo na porta ${porta}`);
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
