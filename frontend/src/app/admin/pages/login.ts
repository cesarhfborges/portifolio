import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {AdminAuth} from '../core/auth';
import {errorMessage} from '../core/api';

@Component({
  selector: 'app-admin-login',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen items-center justify-center bg-[#0b1120] p-4">
      <form class="adm-card w-full max-w-sm space-y-4 shadow-2xl" (ngSubmit)="submit()" #f="ngForm">
        <div class="font-mono text-sm">
          <span class="text-pink-500">~/</span><span class="text-white">portfolio</span>
          <span class="text-[#16f2b3]">/admin</span>
          <p class="mt-1 text-slate-400">$ login</p>
        </div>
        <label class="block">
          <span class="adm-label">E-mail</span>
          <input class="adm-input" type="email" name="email" autocomplete="username" required [(ngModel)]="email" />
        </label>
        <label class="block">
          <span class="adm-label">Senha</span>
          <input class="adm-input" type="password" name="password" autocomplete="current-password" required
                 [(ngModel)]="password" />
        </label>
        @if (error()) {
          <p class="rounded-md border border-red-500/50 bg-red-950/60 px-3 py-2 text-sm text-red-200" role="alert">
            {{ error() }}
          </p>
        }
        <button type="submit" class="adm-btn adm-btn-primary w-full" [disabled]="busy() || f.invalid">
          {{ busy() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
    </div>
  `,
})
export class AdminLoginComponent {
  private readonly auth = inject(AdminAuth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  email = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal('');

  async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.login(this.email, this.password);
      const next = this.route.snapshot.queryParamMap.get('next');
      await this.router.navigateByUrl(next?.startsWith('/admin') ? next : '/admin');
    } catch (err) {
      this.error.set(errorMessage(err));
      this.password = '';
    } finally {
      this.busy.set(false);
    }
  }
}
