import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {filter} from 'rxjs';
import {AdminAuth} from '../core/auth';
import {ConfirmService} from '../ui/confirm';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
}

/** Estrutura do painel: menu lateral, barra superior e área de conteúdo. */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
})
export class AdminShellComponent {
  readonly auth = inject(AdminAuth);
  private readonly confirm = inject(ConfirmService);
  readonly menuOpen = signal(false);

  readonly groups: {title: string; items: NavItem[]}[] = [
    {title: '', items: [{path: '/admin', label: 'Painel', icon: '◧', exact: true}]},
    {
      title: 'Conteúdo',
      items: [
        {path: '/admin/profile', label: 'Perfil', icon: '☺'},
        {path: '/admin/sections', label: 'Seções', icon: '☰'},
        {path: '/admin/content/experiences', label: 'Experiências', icon: '⌘'},
        {path: '/admin/content/educations', label: 'Formação', icon: '✎'},
        {path: '/admin/content/skills', label: 'Skills', icon: '★'},
        {path: '/admin/content/projects', label: 'Projetos', icon: '◆'},
        {path: '/admin/content/social-links', label: 'Links sociais', icon: '⇄'},
        {path: '/admin/ui-strings', label: 'Textos e traduções', icon: 'Aa'},
        {path: '/admin/media', label: 'Mídia', icon: '▣'},
      ],
    },
    {
      title: 'Site',
      items: [
        {path: '/admin/messages', label: 'Mensagens', icon: '✉'},
        {path: '/admin/seo', label: 'SEO e sitemap', icon: '⌕'},
        {path: '/admin/settings', label: 'Configurações', icon: '⚙'},
      ],
    },
    {
      title: 'Administração',
      items: [
        {path: '/admin/users', label: 'Usuários e sessões', icon: '⚇'},
        {path: '/admin/security', label: 'Segurança e rate limit', icon: '⛨'},
        {path: '/admin/audit', label: 'Auditoria', icon: '☷'},
      ],
    },
  ];

  constructor() {
    inject(Router).events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.menuOpen.set(false));
  }

  async logout(): Promise<void> {
    if (await this.confirm.ask('Encerrar a sessão neste navegador?', {title: 'Sair', confirmLabel: 'Sair', danger:
      false})) {
      await this.auth.logout();
    }
  }
}
