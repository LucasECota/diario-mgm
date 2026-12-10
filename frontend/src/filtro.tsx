import { useState, type ReactNode } from 'react';

/** Compara textos sem diferenciar acentos nem maiúsculas. */
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

interface Opcoes<T> {
  /** Outros filtros da tela (categoria, situação). Recebe se há busca, para ela poder valer na lista toda. */
  restringir?: (item: T, buscando: boolean) => boolean;
  /** Controles exibidos ao lado do campo de busca. */
  extra?: ReactNode;
}

/** Busca em uma lista longa. Só muda o que é exibido: os dados continuam completos. */
export function useFiltro<T>(itens: T[], textoDe: (item: T) => string, rotulo = 'Buscar por nome', { restringir, extra }: Opcoes<T> = {}) {
  const [busca, setBusca] = useState('');
  const termo = normalizar(busca);
  const buscando = termo !== '';
  const filtrados = itens.filter((item) => normalizar(textoDe(item)).includes(termo) && (restringir?.(item, buscando) ?? true));
  const campo = itens.length > 0 && (
    <div className="filtro">
      <label>
        {rotulo}
        <input
          type="search" value={busca} onChange={(e) => setBusca(e.target.value)}
          // Enter na busca não pode enviar o formulário em volta (ex.: a chamada)
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          placeholder="Digite parte do nome" autoComplete="off"
        />
      </label>
      {extra}
      <span aria-live="polite">Mostrando {filtrados.length} de {itens.length}</span>
    </div>
  );
  const nadaEncontrado = itens.length > 0 && filtrados.length === 0 && (
    <p className="vazio">{buscando ? `Nada encontrado para “${busca}”.` : 'Nenhum registro nesta seleção.'}</p>
  );
  return { filtrados, buscando, campo, nadaEncontrado, limpar: () => setBusca('') };
}
