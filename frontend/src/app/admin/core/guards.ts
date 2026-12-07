import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';
import {AdminAuth} from './auth';

// inject() só funciona antes do primeiro await (contexto de injeção síncrono)

/** Rotas internas do painel: sem sessão → login (guardando o destino). */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AdminAuth);
  const router = inject(Router);
  if (await auth.ensure()) return true;
  return router.createUrlTree(['/admin/login'], {queryParams: {next: state.url}});
};

/** Tela de login: já logado → painel. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AdminAuth);
  const router = inject(Router);
  return (await auth.ensure()) ? router.createUrlTree(['/admin']) : true;
};
