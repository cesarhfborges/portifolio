import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {firstValueFrom, Observable} from 'rxjs';
import {ApiError} from './models';

/** Erro de chamada à API com a mensagem já pronta para mostrar ao usuário. */
export class ApiCallError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues: ApiError['issues'] = [],
  ) {
    super(message);
  }
}

/**
 * Acesso à API do painel. Cookies de sessão vão sozinhos (same-origin) e o Angular
 * envia o X-XSRF-TOKEN a partir do cookie XSRF-TOKEN em métodos de escrita.
 * 401 em qualquer chamada avisa o AdminAuth (sessão encerrada → tela de login).
 */
@Injectable({providedIn: 'root'})
export class AdminApi {
  private readonly http = inject(HttpClient);
  /** registrado pelo AdminAuth (evita dependência circular) */
  onUnauthorized: (() => void) | null = null;

  get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
    const clean = Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '')) as
      Record<string, string | number | boolean>;
    return this.run(this.http.get<T>(`/api${path}`, {params: clean}));
  }

  post<T>(path: string, body: unknown = {}): Promise<T> {
    return this.run(this.http.post<T>(`/api${path}`, body));
  }

  put<T>(path: string, body: unknown = {}): Promise<T> {
    return this.run(this.http.put<T>(`/api${path}`, body));
  }

  patch<T>(path: string, body: unknown = {}): Promise<T> {
    return this.run(this.http.patch<T>(`/api${path}`, body));
  }

  delete<T>(path: string, params?: Record<string, string | boolean>): Promise<T> {
    return this.run(this.http.delete<T>(`/api${path}`, {params}));
  }

  upload<T>(path: string, form: FormData): Promise<T> {
    return this.run(this.http.post<T>(`/api${path}`, form));
  }

  private async run<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (err) {
      throw this.toError(err);
    }
  }

  private toError(err: unknown): ApiCallError {
    if (!(err instanceof HttpErrorResponse)) return new ApiCallError(0, 'Erro inesperado');
    if (err.status === 401) this.onUnauthorized?.();
    const body = err.error as Partial<ApiError> | null;
    if (err.status === 0) return new ApiCallError(0, 'Sem conexão com a API');
    if (err.status === 429) return new ApiCallError(429, body?.message ?? 'Muitas requisições, aguarde um pouco');
    const issues = body?.issues ?? [];
    const detail = issues.length ? ': ' + issues.map(i => `${i.path || 'campo'} ${i.message}`).join('; ') : '';
    return new ApiCallError(err.status, (body?.message ?? `Erro ${err.status}`) + detail, issues);
  }
}

/** Mensagem amigável de qualquer erro. */
export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Erro inesperado');
