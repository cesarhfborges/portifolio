import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { AppMenuitem } from './app.menuitem';

/** Mantém o item destacado nas subpáginas (ex.: /content/projects/123). */
const SUBSET = { paths: 'subset', queryParams: 'ignored', matrixParams: 'ignored', fragment: 'ignored' } as const;

@Component({
    selector: 'app-menu',
    standalone: true,
    imports: [CommonModule, AppMenuitem, RouterModule],
    template: `<ul class="layout-menu">
        @for (item of model; track item.label) {
            @if (!item.separator) {
                <li app-menuitem [item]="item" [root]="true"></li>
            } @else {
                <li class="menu-separator"></li>
            }
        }
    </ul> `
})
export class AppMenu {
    readonly model: MenuItem[] = [
        {
            label: 'Início',
            items: [{ label: 'Painel', icon: 'pi pi-fw pi-home', routerLink: ['/'] }]
        },
        {
            label: 'Conteúdo do site',
            items: [
                { label: 'Perfil', icon: 'pi pi-fw pi-id-card', routerLink: ['/profile'] },
                { label: 'Seções da home', icon: 'pi pi-fw pi-th-large', routerLink: ['/sections'] },
                { label: 'Experiências', icon: 'pi pi-fw pi-briefcase', routerLink: ['/content/experiences'], routerLinkActiveOptions: SUBSET },
                { label: 'Formação acadêmica', icon: 'pi pi-fw pi-graduation-cap', routerLink: ['/content/academic'], routerLinkActiveOptions: SUBSET },
                { label: 'Cursos complementares', icon: 'pi pi-fw pi-book', routerLink: ['/content/educations'], routerLinkActiveOptions: SUBSET },
                { label: 'Skills', icon: 'pi pi-fw pi-star', routerLink: ['/content/skills'], routerLinkActiveOptions: SUBSET },
                { label: 'Projetos', icon: 'pi pi-fw pi-folder', routerLink: ['/content/projects'], routerLinkActiveOptions: SUBSET },
                { label: 'Links sociais', icon: 'pi pi-fw pi-share-alt', routerLink: ['/content/social-links'], routerLinkActiveOptions: SUBSET },
                { label: 'Currículo (PDF)', icon: 'pi pi-fw pi-file-pdf', routerLink: ['/resume'] },
                { label: 'Textos e traduções', icon: 'pi pi-fw pi-language', routerLink: ['/ui-strings'] },
                { label: 'Mídia', icon: 'pi pi-fw pi-images', routerLink: ['/media'] }
            ]
        },
        {
            label: 'Contato',
            items: [{ label: 'Mensagens', icon: 'pi pi-fw pi-inbox', routerLink: ['/messages'] }]
        },
        {
            label: 'Site',
            items: [
                { label: 'SEO e sitemap', icon: 'pi pi-fw pi-globe', routerLink: ['/seo'] },
                { label: 'Configurações', icon: 'pi pi-fw pi-cog', routerLink: ['/settings'] }
            ]
        },
        {
            label: 'Administração',
            items: [
                { label: 'Usuários e sessões', icon: 'pi pi-fw pi-users', routerLink: ['/users'], routerLinkActiveOptions: SUBSET },
                { label: 'Segurança e rate limit', icon: 'pi pi-fw pi-shield', routerLink: ['/security'] },
                { label: 'Auditoria', icon: 'pi pi-fw pi-history', routerLink: ['/audit'] },
                { label: 'API (Swagger)', icon: 'pi pi-fw pi-code', url: '/api/docs', target: '_blank' }
            ]
        }
    ];
}
