import {WorkspaceService} from '../../shared/services/workspace.service';
import {ChangeDetectionStrategy, Component, inject} from '@angular/core';

@Component({
  selector: 'app-home',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './home.component.html'
})
export class HomeComponent {
  readonly sections = inject(WorkspaceService).pageSections;
}
