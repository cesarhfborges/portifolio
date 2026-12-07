import { Component } from '@angular/core';

@Component({
    standalone: true,
    selector: 'app-footer',
    template: `<div class="layout-footer">
        Painel do portfólio ·
        <a href="/api/docs" target="_blank" rel="noopener" class="text-primary font-bold hover:underline">API</a>
    </div>`
})
export class AppFooter {}
