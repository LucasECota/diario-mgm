import { useState } from 'react';

/** Compara textos sem diferenciar acentos nem maiúsculas. */
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Busca em uma lista longa. Só muda o que é exibido: os dados continuam completos. */
export function useFiltro<T>(itens: T[], textoDe: (item: T) => string, rotulo = 'Buscar por nome') {
  const [busca, setBusca] = useState('');
  const termo = normalizar(busca);
  const filtrados = itens.filter((item) => normalizar(textoDe(item)).includes(termo));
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
      <span aria-live="polite">Mostrando {filtrados.length} de {itens.length}</span>
    </div>
  );
  const nadaEncontrado = itens.length > 0 && filtrados.length === 0 && (
    <p className="vazio">Nada encontrado para “{busca}”.</p>
  );
  return { filtrados, campo, nadaEncontrado, limpar: () => setBusca('') };
}
