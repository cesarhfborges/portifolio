import {ChangeDetectionStrategy, Component, HostListener, inject} from '@angular/core';
import {ResumeDownloadService} from '../../services/resume-download.service';

/** Modal de progresso do download do currículo (estilo terminal, como o resto do site). */
@Component({
  selector: 'app-resume-progress',
  standalone: false,
  templateUrl: './resume-progress.component.html',
  styleUrl: './resume-progress.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResumeProgressComponent {
  readonly resume = inject(ResumeDownloadService);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.resume.step() === 'error') this.resume.close();
  }
}
