import {ChangeDetectionStrategy, Component} from '@angular/core';
import {RouterOutlet} from '@angular/router';
import {ToastsComponent} from './ui/toast';
import {ConfirmDialogComponent} from './ui/confirm';
import {ImageCropperComponent} from './ui/image-cropper';
import {MediaPickerComponent} from './ui/media';

/** Raiz do painel: rotas + camadas globais (avisos, confirmação, mídia e recorte). */
@Component({
  selector: 'app-admin-root',
  imports: [RouterOutlet, ToastsComponent, ConfirmDialogComponent, ImageCropperComponent, MediaPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet />
    <app-media-picker />
    <app-image-cropper />
    <app-admin-confirm />
    <app-admin-toasts />
  `,
})
export class AdminRootComponent {}
