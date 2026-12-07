import {PortfolioStore} from '../../../core/state/portfolio.store';
import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';

@Component({
  selector: 'app-projects',
  standalone: false,
  templateUrl: './projects.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './projects.component.css'
})
export class ProjectsComponent {
  private readonly store = inject(PortfolioStore);
  private readonly featured = computed(() => this.store.projects().slice(0, 4));

  get projects() {
    return this.featured();
  }
}
