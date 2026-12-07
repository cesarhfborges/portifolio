import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import type { paths } from './schema';

/**
 * Cliente tipado da API a partir do Swagger (src/app/core/api/schema.d.ts, gerado com
 * `npm run api:generate`). Caminhos, parâmetros, corpo e resposta vêm da documentação:
 * se a API mudar, regenere o arquivo e o compilador aponta o que quebrou.
 */

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export type ApiPath = keyof paths;
type Op<P extends ApiPath, M extends Method> = NonNullable<paths[P][M]>;

/** Caminhos que aceitam o método M. */
export type PathsFor<M extends Method> = { [P in ApiPath]: [Op<P, M>] extends [never] ? never : P }[ApiPath];

type JsonOf<T> = T extends { content: { 'application/json': infer J } } ? J : unknown;
type Responses<P extends ApiPath, M extends Method> = Op<P, M> extends { responses: infer R } ? R : never;

/** Corpo da resposta de sucesso (200/201). */
export type ApiResponse<P extends ApiPath, M extends Method> = JsonOf<Responses<P, M>[Extract<keyof Responses<P, M>, 200 | 201>]>;

/** Corpo da requisição. */
export type ApiBody<P extends ApiPath, M extends Method> = Op<P, M> extends { requestBody?: { content: { 'application/json': infer B } } } ? B : never;

type Params<P extends ApiPath, M extends Method> = Op<P, M> extends { parameters: infer X } ? X : never;
type PathParams<P extends ApiPath, M extends Method> = Params<P, M> extends { path: infer V } ? V : never;
type QueryParams<P extends ApiPath, M extends Method> = Params<P, M> extends { query?: infer V } ? V : never;

export interface CallOptions<P extends ApiPath, M extends Method> {
    path?: PathParams<P, M>;
    query?: QueryParams<P, M>;
}

/** Erro já com a mensagem pronta para o usuário. */
export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
        readonly issues: { path: string; message: string }[] = []
    ) {
        super(message);
    }
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Erro inesperado');

@Injectable({ providedIn: 'root' })
export class Api {
    private readonly http = inject(HttpClient);

    get<P extends PathsFor<'get'>>(path: P, opts: CallOptions<P, 'get'> = {}): Promise<ApiResponse<P, 'get'>> {
        return this.run(this.http.get<ApiResponse<P, 'get'>>(this.url(path, opts.path), { params: this.query(opts.query) }));
    }

    post<P extends PathsFor<'post'>>(path: P, body?: ApiBody<P, 'post'>, opts: CallOptions<P, 'post'> = {}): Promise<ApiResponse<P, 'post'>> {
        return this.run(this.http.post<ApiResponse<P, 'post'>>(this.url(path, opts.path), body ?? {}, { params: this.query(opts.query) }));
    }

    put<P extends PathsFor<'put'>>(path: P, body: ApiBody<P, 'put'>, opts: CallOptions<P, 'put'> = {}): Promise<ApiResponse<P, 'put'>> {
        return this.run(this.http.put<ApiResponse<P, 'put'>>(this.url(path, opts.path), body, { params: this.query(opts.query) }));
    }

    patch<P extends PathsFor<'patch'>>(path: P, body: ApiBody<P, 'patch'>, opts: CallOptions<P, 'patch'> = {}): Promise<ApiResponse<P, 'patch'>> {
        return this.run(this.http.patch<ApiResponse<P, 'patch'>>(this.url(path, opts.path), body, { params: this.query(opts.query) }));
    }

    delete<P extends PathsFor<'delete'>>(path: P, opts: CallOptions<P, 'delete'> = {}): Promise<ApiResponse<P, 'delete'>> {
        return this.run(this.http.delete<ApiResponse<P, 'delete'>>(this.url(path, opts.path), { params: this.query(opts.query) }));
    }

    /** Upload multipart (o Swagger não descreve o corpo multipart). */
    upload<T>(path: ApiPath, form: FormData): Promise<T> {
        return this.run(this.http.post<T>(path, form));
    }

    /**
     * Acesso sem tipagem forte, para telas genéricas (ex.: CRUD dirigido por configuração)
     * que escolhem o caminho em tempo de execução.
     */
    raw<T>(method: Method, path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
        return this.run(this.http.request<T>(method.toUpperCase(), path, { body, params: this.query(query) }));
    }

    private url(path: string, params?: unknown): string {
        const values = (params ?? {}) as Record<string, string | number>;

        return path.replace(/\{(\w+)\}/g, (_, key: string) => encodeURIComponent(String(values[key])));
    }

    private query(query: unknown): Record<string, string | number | boolean> {
        return Object.fromEntries(Object.entries((query ?? {}) as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Record<string, string | number | boolean>;
    }

    private async run<T>(request: Observable<T>): Promise<T> {
        try {
            return await firstValueFrom(request);
        } catch (err) {
            throw toApiError(err);
        }
    }
}

function toApiError(err: unknown): ApiError {
    if (!(err instanceof HttpErrorResponse)) return new ApiError(0, 'Erro inesperado');
    if (err.status === 0) return new ApiError(0, 'Sem conexão com a API');
    const body = (err.error ?? {}) as { message?: string; issues?: { path: string; message: string }[] };
    const issues = body.issues ?? [];
    const detail = issues.length ? ': ' + issues.map((i) => `${i.path || 'campo'} ${i.message}`).join('; ') : '';

    return new ApiError(err.status, (body.message ?? `Erro ${err.status}`) + detail, issues);
}
