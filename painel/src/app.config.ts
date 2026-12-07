import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, LOCALE_ID, provideAppInitializer, provideZonelessChangeDetection } from '@angular/core';
import { IMAGE_CONFIG, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import Aura from '@primeuix/themes/aura';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { appRoutes } from './app.routes';
import { sessionInterceptor } from './app/core/auth/interceptor';
import { PT_BR } from './app/core/ui/primeng-pt-br';
import { ThemeService } from './app/layout/service/theme.service';

registerLocaleData(localePt);

export const appConfig: ApplicationConfig = {
    providers: [
        provideRouter(appRoutes, withComponentInputBinding(), withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })),
        // o Angular envia o X-XSRF-TOKEN (lido do cookie XSRF-TOKEN) em POST/PUT/PATCH/DELETE
        provideHttpClient(withFetch(), withInterceptors([sessionInterceptor])),
        provideZonelessChangeDetection(),
        { provide: LOCALE_ID, useValue: 'pt-BR' },
        // prévias de imagens enviadas são mostradas reduzidas de propósito
        { provide: IMAGE_CONFIG, useValue: { disableImageSizeWarning: true, disableImageLazyLoadWarning: true } },
        MessageService,
        ConfirmationService,
        providePrimeNG({ theme: { preset: Aura, options: { darkModeSelector: '.app-dark' } }, translation: PT_BR }),
        // aplica o tema salvo neste navegador (cores/estilo) antes da primeira tela
        provideAppInitializer(() => inject(ThemeService).init())
    ]
};
