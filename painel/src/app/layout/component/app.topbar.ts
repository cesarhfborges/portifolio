import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { StyleClassModule } from 'primeng/styleclass';
import { AppConfigurator } from './app.configurator';
import { LayoutService } from '@/app/layout/service/layout.service';
import { Auth } from '@/app/core/auth/auth';
import { Branding } from '@/app/core/branding';

@Component({
    selector: 'app-topbar',
    standalone: true,
    imports: [RouterModule, CommonModule, StyleClassModule, AppConfigurator],
    template: ` <div class="layout-topbar">
        <div class="layout-topbar-logo-container">
            <button class="layout-menu-button layout-topbar-action" (click)="layoutService.onMenuToggle()" aria-label="Abrir ou fechar o menu">
                <i class="pi pi-bars"></i>
            </button>
            <a class="layout-topbar-logo" routerLink="/">
                @if (branding.logo(); as logo) {
                    <img [src]="logo" alt="" class="h-9 w-auto max-w-32 object-contain" />
                } @else {
                    <span class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary text-primary-contrast font-bold text-lg">{{ branding.name().charAt(0) }}</span>
                }
                <span class="truncate max-w-56">{{ branding.name() }}</span>
            </a>
        </div>

        <div class="layout-topbar-actions">
            <div class="layout-config-menu">
                <button type="button" class="layout-topbar-action" (click)="toggleDarkMode()" [attr.aria-label]="layoutService.isDarkTheme() ? 'Tema claro' : 'Tema escuro'">
                    <i [ngClass]="{ 'pi ': true, 'pi-moon': layoutService.isDarkTheme(), 'pi-sun': !layoutService.isDarkTheme() }"></i>
                </button>
                <div class="relative">
                    <button
                        class="layout-topbar-action layout-topbar-action-highlight"
                        aria-label="Cores do painel"
                        title="Cores do painel"
                        pStyleClass="@next"
                        enterFromClass="hidden"
                        enterActiveClass="animate-scalein"
                        leaveToClass="hidden"
                        leaveActiveClass="animate-fadeout"
                        [hideOnOutsideClick]="true"
                    >
                        <i class="pi pi-palette"></i>
                    </button>
                    <app-configurator />
                </div>
            </div>

            <button
                class="layout-topbar-menu-button layout-topbar-action"
                aria-label="Mais opções"
                pStyleClass="@next"
                enterFromClass="hidden"
                enterActiveClass="animate-scalein"
                leaveToClass="hidden"
                leaveActiveClass="animate-fadeout"
                [hideOnOutsideClick]="true"
            >
                <i class="pi pi-ellipsis-v"></i>
            </button>

            <div class="layout-topbar-menu hidden lg:block">
                <div class="layout-topbar-menu-content">
                    <a class="layout-topbar-action" href="/" target="_blank" rel="noopener" title="Abrir o site em outra aba">
                        <i class="pi pi-external-link"></i>
                        <span>Ver site</span>
                    </a>
                    <a class="layout-topbar-action" [routerLink]="myAccount()" [title]="auth.user()?.email ?? ''">
                        <i class="pi pi-user"></i>
                        <span>{{ auth.user()?.name ?? 'Minha conta' }}</span>
                    </a>
                    <button type="button" class="layout-topbar-action" (click)="auth.logout()" title="Sair do painel">
                        <i class="pi pi-sign-out"></i>
                        <span>Sair</span>
                    </button>
                </div>
            </div>
        </div>
    </div>`
})
export class AppTopbar {
    readonly layoutService = inject(LayoutService);
    readonly auth = inject(Auth);
    readonly branding = inject(Branding);
    readonly myAccount = computed(() => ['/users', this.auth.user()?.id ?? '']);

    constructor() {
        void this.branding.load();
    }

    toggleDarkMode() {
        this.layoutService.layoutConfig.update((state) => ({ ...state, darkTheme: !state.darkTheme }));
    }
}
