// Porta do padrão Adapter (seção 7 do documento de arquitetura).
// O domínio conhece só esta interface; a biblioteca de PDF fica atrás de um adaptador.

export interface CelulaPdf {
  texto: string;
  /** Segunda linha, menor: por exemplo, a situação embaixo da nota. */
  detalhe?: string;
  /** Valor abaixo do mínimo: o adaptador destaca. */
  alerta?: boolean;
}

export interface PaginaPdf {
  /** Identificação do documento, em pares rótulo e valor. */
  campos: [string, string][];
  /** A primeira linha é o cabeçalho; a primeira coluna, o nome do item. */
  tabela: CelulaPdf[][];
  /** Frase em destaque logo abaixo da tabela, como o resultado final. */
  destaque?: CelulaPdf;
  observacoes: string[];
}

export interface DocumentoPdf {
  titulo: string;
  /** Imagem em data URL. */
  brasao: string;
  /** Linhas do cabeçalho da instituição; a primeira é o nome. */
  instituicao: string[];
  paginas: PaginaPdf[];
  assinaturas: string[];
  rodape: string;
}

export interface GeradorPdf {
  gerar(documento: DocumentoPdf): Promise<Buffer>;
}
