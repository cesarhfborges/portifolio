import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';

// inject() precisa vir antes do primeiro await (contexto de injeção síncrono)

/** Telas do painel: sem sessão → login (guardando o destino). */
export const authGuard: CanActivateFn = async (_route, state) => {
    const auth = inject(Auth);
    const router = inject(Router);

    if (await auth.ensure()) return true;

    return router.createUrlTree(['/login'], { queryParams: state.url !== '/' ? { next: state.url } : {} });
};

/** Tela de login: já logado → início do painel. */
export const guestGuard: CanActivateFn = async () => {
    const auth = inject(Auth);
    const router = inject(Router);

    return (await auth.ensure()) ? router.createUrlTree(['/']) : true;
};
