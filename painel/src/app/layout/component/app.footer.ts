import { Component, inject } from '@angular/core';
import { Branding } from '../../core/branding';

@Component({
    standalone: true,
    selector: 'app-footer',
    template: `<div class="layout-footer">
        {{ branding.brand()?.admin?.footerText || 'Painel · ' + branding.name() }} ·
        <a href="/api/docs" target="_blank" rel="noopener" class="text-primary font-bold hover:underline">API</a>
    </div>`
})
export class AppFooter {
    readonly branding = inject(Branding);
}
