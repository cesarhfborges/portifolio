import {PortfolioStore} from '../../../core/state/portfolio.store';
import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {faChevronDown, faChevronRight, faFolder, faFolderOpen} from '@fortawesome/free-solid-svg-icons';
import {Education} from '../../../shared/models/education.interface';

export interface EducationFile extends Education {
  /** nome de arquivo exibido na árvore, ex.: "curso-php-7.md" */
  fileName: string;
  /** conteúdo do "arquivo" em linhas, calculado uma vez (o @for não recria as views) */
  lines: MdLine[];
}

export interface YearFolder {
  year: string;
  files: EducationFile[];
}

/** "Curso PHP 7" → "curso-php-7.md" (no máximo 4 palavras, sem acentos). */
export function toFileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s.]/g, ' ')
    .replace(/\./g, '-')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join('-');
  return `${slug || 'curso'}.md`;
}

/** Linha do "arquivo markdown" mostrado no editor. */
interface MdLine {
  kind: 'h1' | 'meta' | 'h2' | 'item' | 'blank';
  label?: string;
  text?: string;
}

@Component({
  selector: 'app-education',
  standalone: false,
  templateUrl: './education.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './education.component.css'
})
export class EducationComponent {
  readonly faFolder = faFolder;
  readonly faFolderOpen = faFolderOpen;
  readonly faChevronDown = faChevronDown;
  readonly faChevronRight = faChevronRight;

  private readonly store = inject(PortfolioStore);

  /** Cursos agrupados em pastas por ano, do mais recente para o mais antigo (recalcula ao trocar de idioma). */
  private readonly foldersView = computed<YearFolder[]>(() => this.buildFolders(this.store.educations()));

  get folders(): YearFolder[] {
    return this.foldersView();
  }

  get total(): number {
    return this.store.educations().length;
  }

  /** Curso aberto no editor — começa pelo mais recente. */
  readonly selectedId = signal<string>(this.foldersView()[0]?.files[0]?.id ?? '');

  /** Pastas expandidas — começa só com a mais recente. */
  readonly expanded = signal<Set<string>>(new Set(this.foldersView().slice(0, 1).map(f => f.year)));

  readonly selected = computed<EducationFile | undefined>(() =>
    this.foldersView().flatMap(f => f.files).find(f => f.id === this.selectedId())
  );

  isExpanded(year: string): boolean {
    return this.expanded().has(year);
  }

  toggleFolder(year: string): void {
    const next = new Set(this.expanded());
    if (next.has(year)) {
      next.delete(year);
    } else {
      next.add(year);
    }
    this.expanded.set(next);
  }

  open(file: EducationFile): void {
    this.selectedId.set(file.id);
  }

  /** Conteúdo do "arquivo" em linhas, para o editor numerar. */
  private buildLines(item: Education): MdLine[] {
    return [
      {kind: 'h1', text: item.title},
      {kind: 'blank'},
      {kind: 'meta', label: 'app.academic.institution', text: item.institution},
      ...(item.duration ? [{kind: 'meta' as const, label: 'app.academic.year', text: item.duration}] : []),
      ...(item.topics?.length
        ? [
          {kind: 'blank' as const},
          {kind: 'h2' as const, label: 'app.academic.topics'},
          ...item.topics.map(t => ({kind: 'item' as const, text: t})),
        ]
        : []),
    ];
  }

  private buildFolders(data: Education[]): YearFolder[] {
    const byYear = new Map<string, EducationFile[]>();
    for (const item of data) {
      const list = byYear.get(item.duration) ?? [];
      list.push({...item, fileName: toFileName(item.title), lines: this.buildLines(item)});
      byYear.set(item.duration, list);
    }
    // mais recente primeiro; sem ano (certificações, capacitações) no fim
    return [...byYear.entries()]
      .sort(([a], [b]) => (!a ? 1 : !b ? -1 : b.localeCompare(a)))
      .map(([year, files]) => ({year, files}));
  }
}
