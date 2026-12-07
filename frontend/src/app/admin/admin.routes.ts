import {Routes} from '@angular/router';
import {authGuard, guestGuard} from './core/guards';
import {AdminRootComponent} from './admin-root';
import {AdminShellComponent} from './layout/shell';
import {AdminLoginComponent} from './pages/login';

/** Rotas do painel (carregadas sob demanda em /admin). */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminRootComponent,
    children: [
      {path: 'login', component: AdminLoginComponent, canActivate: [guestGuard], title: 'Entrar — Painel'},
      {
        path: '',
        component: AdminShellComponent,
        canActivate: [authGuard],
        children: [
          {path: '', title: 'Painel', loadComponent: () => import('./pages/dashboard').then(m => m.DashboardComponent)},
          {path: 'profile', title: 'Perfil — Painel',
            loadComponent: () => import('./pages/profile').then(m => m.ProfileComponent)},
          {path: 'sections', title: 'Seções — Painel',
            loadComponent: () => import('./pages/sections').then(m => m.SectionsComponent)},
          {path: 'content/:resource', title: 'Conteúdo — Painel',
            loadComponent: () => import('./pages/resource/resource-list').then(m => m.ResourceListComponent)},
          {path: 'content/:resource/:id', title: 'Editar — Painel',
            loadComponent: () => import('./pages/resource/resource-form').then(m => m.ResourceFormComponent)},
          {path: 'ui-strings', title: 'Textos — Painel',
            loadComponent: () => import('./pages/ui-strings').then(m => m.UiStringsComponent)},
          {path: 'media', title: 'Mídia — Painel',
            loadComponent: () => import('./pages/media').then(m => m.MediaPageComponent)},
          {path: 'messages', title: 'Mensagens — Painel',
            loadComponent: () => import('./pages/messages').then(m => m.MessagesComponent)},
          {path: 'seo', title: 'SEO — Painel', loadComponent: () => import('./pages/seo').then(m => m.SeoComponent)},
          {path: 'settings', title: 'Configurações — Painel',
            loadComponent: () => import('./pages/settings').then(m => m.SettingsComponent)},
          {path: 'users', title: 'Usuários — Painel',
            loadComponent: () => import('./pages/users').then(m => m.UsersComponent)},
          {path: 'users/:id', title: 'Usuário — Painel',
            loadComponent: () => import('./pages/user-detail').then(m => m.UserDetailComponent)},
          {path: 'security', title: 'Segurança — Painel',
            loadComponent: () => import('./pages/security').then(m => m.SecurityComponent)},
          {path: 'audit', title: 'Auditoria — Painel',
            loadComponent: () => import('./pages/audit').then(m => m.AuditComponent)},
        ],
      },
      {path: '**', redirectTo: ''},
    ],
  },
];
