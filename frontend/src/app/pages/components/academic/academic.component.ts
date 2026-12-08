import {PortfolioStore} from '../../../core/state/portfolio.store';
import {ChangeDetectionStrategy, Component, computed, inject, OnInit, signal} from '@angular/core';

/** Linha do "arquivo TOML": chave = valor, com valor string ou lista. */
interface TomlEntry {
  key: string;
  value: string | string[];
}

interface TomlTable {
  id: string;
  entries: TomlEntry[];
}

/**
 * Formação acadêmica (ensino médio, graduação, pós…) separada dos cursos
 * complementares. Mostrada como um arquivo formacao.toml aberto no editor.
 */
@Component({
  selector: 'app-academic',
  standalone: false,
  templateUrl: './academic.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './academic.component.css'
})
export class AcademicComponent implements OnInit {
  private readonly store = inject(PortfolioStore);
  readonly lottie = signal<unknown>(null);

  /** Uma tabela [[formacao]] por curso; chaves traduzidas (recalcula ao trocar de idioma). */
  readonly tables = computed<TomlTable[]>(() =>
    this.store.degrees().map(d => ({
      id: d.id,
      entries: [
        {key: 'app.degrees.course', value: d.title},
        {key: 'app.degrees.institution', value: d.institution},
        ...(d.duration ? [{key: 'app.degrees.period', value: d.duration}] : []),
        ...(d.topics.length ? [{key: 'app.degrees.topics', value: d.topics}] : []),
      ],
    })),
  );

  ngOnInit(): void {
    fetch('assets/lottie/study.json')
      .then(res => res.json())
      .then(data => this.lottie.set(data))
      .catch(() => undefined);
  }

  isList(value: string | string[]): value is string[] {
    return Array.isArray(value);
  }
}
