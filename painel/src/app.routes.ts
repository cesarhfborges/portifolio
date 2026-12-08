import { Routes } from '@angular/router';
import { AppLayout } from './app/layout/component/app.layout';
import { authGuard, guestGuard } from './app/core/auth/guards';
import { Notfound } from './app/pages/notfound/notfound';

/**
 * O painel é servido em /admin (base href). Sem sessão, qualquer tela leva ao login;
 * logado, /admin abre o início do painel.
 */
export const appRoutes: Routes = [
    { path: 'login', canActivate: [guestGuard], title: 'Entrar — Painel', loadComponent: () => import('./app/pages/auth/login').then((m) => m.Login) },
    {
        path: '',
        component: AppLayout,
        canActivate: [authGuard],
        children: [
            { path: '', title: 'Início — Painel', loadComponent: () => import('./app/pages/dashboard/dashboard').then((m) => m.Dashboard) },
            { path: 'profile', title: 'Perfil — Painel', loadComponent: () => import('./app/pages/profile/profile').then((m) => m.ProfilePage) },
            { path: 'sections', title: 'Seções — Painel', loadComponent: () => import('./app/pages/sections/sections').then((m) => m.SectionsPage) },
            { path: 'content/:resource', title: 'Conteúdo — Painel', loadComponent: () => import('./app/pages/content/content-list').then((m) => m.ContentList) },
            { path: 'content/:resource/:id', title: 'Editar — Painel', loadComponent: () => import('./app/pages/content/content-form').then((m) => m.ContentForm) },
            { path: 'resume', title: 'Currículo — Painel', loadComponent: () => import('./app/pages/resume/resume').then((m) => m.ResumePage) },
            { path: 'ui-strings', title: 'Textos — Painel', loadComponent: () => import('./app/pages/ui-strings/ui-strings').then((m) => m.UiStringsPage) },
            { path: 'media', title: 'Mídia — Painel', loadComponent: () => import('./app/pages/media/media').then((m) => m.MediaPage) },
            { path: 'messages', title: 'Mensagens — Painel', loadComponent: () => import('./app/pages/messages/messages').then((m) => m.MessagesPage) },
            { path: 'seo', title: 'SEO e sitemap — Painel', loadComponent: () => import('./app/pages/seo/seo').then((m) => m.SeoPage) },
            { path: 'settings', title: 'Configurações — Painel', loadComponent: () => import('./app/pages/settings/settings').then((m) => m.SettingsPage) },
            { path: 'users', title: 'Usuários — Painel', loadComponent: () => import('./app/pages/users/users').then((m) => m.UsersPage) },
            { path: 'users/:id', title: 'Usuário — Painel', loadComponent: () => import('./app/pages/users/user-detail').then((m) => m.UserDetailPage) },
            { path: 'security', title: 'Segurança — Painel', loadComponent: () => import('./app/pages/security/security').then((m) => m.SecurityPage) },
            { path: 'audit', title: 'Auditoria — Painel', loadComponent: () => import('./app/pages/audit/audit').then((m) => m.AuditPage) }
        ]
    },
    { path: 'notfound', component: Notfound, title: 'Página não encontrada' },
    { path: '**', redirectTo: '/notfound' }
];
