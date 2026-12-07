import { afterNextRender, Component, DestroyRef, ElementRef, inject, input, output, viewChild } from '@angular/core';

interface TurnstileApi {
    render(el: HTMLElement, opts: Record<string, unknown>): string;
    reset(id: string): void;
    remove(id: string): void;
}

declare global {
    interface Window {
        turnstile?: TurnstileApi;
    }
}

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;

/** Carrega o script do Turnstile uma única vez (renderização explícita, própria para SPA). */
function loadTurnstile(): Promise<TurnstileApi> {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    loading ??= new Promise<TurnstileApi>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = SCRIPT_URL;
        script.async = true;
        script.defer = true;
        script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile indisponível')));
        script.onerror = () => {
            loading = null;
            reject(new Error('Não foi possível carregar o Turnstile'));
        };
        document.head.appendChild(script);
    });
    return loading;
}

/**
 * Widget do Cloudflare Turnstile. Emite o token quando o desafio é resolvido e `null` quando
 * expira ou falha. Tokens valem uma vez: chame `reset()` depois de cada envio.
 */
@Component({
    selector: 'app-turnstile',
    standalone: true,
    template: `<div #host class="min-h-[65px]"></div>`
})
export class TurnstileComponent {
    readonly siteKey = input.required<string>();
    readonly action = input.required<string>();
    /** idioma do widget (Cloudflare usa minúsculas: pt-br, en) */
    readonly language = input('auto');
    readonly token = output<string | null>();
    readonly failed = output<string>();

    private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
    private widgetId: string | null = null;
    private api: TurnstileApi | null = null;
    private destroyed = false;

    constructor() {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            loadTurnstile()
                .then((api) => {
                    if (this.widgetId !== null) return;
                    this.api = api;
                    this.widgetId = api.render(this.host().nativeElement, {
                        sitekey: this.siteKey(),
                        action: this.action(),
                        theme: 'dark',
                        language: this.language(),
                        callback: (t: string) => !this.destroyed && this.token.emit(t),
                        'expired-callback': () => this.token.emit(null),
                        'error-callback': () => {
                            this.token.emit(null);
                            this.failed.emit('turnstile-error');
                        }
                    });
                })
                .catch((err: Error) => this.failed.emit(err.message));
        });
        destroyRef.onDestroy(() => {
            this.destroyed = true;
            if (this.api && this.widgetId !== null) this.api.remove(this.widgetId);
        });
    }

    /** Novo desafio (o token anterior já foi consumido). */
    reset(): void {
        if (this.destroyed) return;
        this.token.emit(null);
        if (this.api && this.widgetId !== null) this.api.reset(this.widgetId);
    }
}
