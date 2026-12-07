import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ImageCropper } from './app/core/media/image-cropper';
import { MediaPicker } from './app/core/media/media';

@Component({
    selector: 'app-root',
    standalone: true,
    imports: [RouterModule, ToastModule, ConfirmDialogModule, ImageCropper, MediaPicker],
    template: `
        <router-outlet />
        <p-toast position="bottom-right" />
        <p-confirmdialog [style]="{ width: '28rem' }" />
        <app-media-picker />
        <app-image-cropper />
    `
})
export class AppComponent {}
