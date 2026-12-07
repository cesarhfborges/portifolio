import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { Auth } from './auth';

/** 401 em qualquer chamada → sessão perdida (vai para o login). */
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
    const auth = inject(Auth);

    return next(req).pipe(
        catchError((err: unknown) => {
            if (err instanceof HttpErrorResponse && err.status === 401 && !req.url.endsWith('/api/auth/login')) auth.sessionLost();

            return throwError(() => err);
        })
    );
};
