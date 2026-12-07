/**
 * Cada seção do portfólio é tratada como um "arquivo" aberto na IDE:
 * vira uma aba no header, aparece no breadcrumb e define o modo de linguagem da barra de status.
 * Os dados vêm das seções cadastradas no admin (GET /api/public/bootstrap → sections).
 */
export interface WorkspaceFile {
  /** id do elemento da seção na página (também usado na âncora do link) */
  id: string;
  /** chave de tradução do nome do arquivo (ex.: "sobre.md" / "about.md") */
  file: string;
  /** chave de tradução do nome da seção, usada em tooltips e no menu mobile */
  label: string;
  /** rótulo do "ícone" do tipo de arquivo */
  badge: string;
  /** cor do ícone do tipo de arquivo */
  color: string;
  /** modo de linguagem mostrado na barra de status */
  language: string;
}

/** Arquivo "aberto" enquanto o usuário está no hero (usado se a seção hero não vier da API). */
export const DEFAULT_HERO_FILE: WorkspaceFile = {
  id: 'hero', file: 'app.files.hero', label: 'app.files.hero', badge: 'TS', color: '#3178c6', language: 'TypeScript',
};
