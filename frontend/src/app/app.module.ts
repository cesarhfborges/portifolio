import {ResumeProgressComponent} from './shared/components/resume-progress/resume-progress.component';
import {AcademicComponent} from './pages/components/academic/academic.component';
import {IMAGE_CONFIG} from '@angular/common';
import {
  DEFAULT_CURRENCY_CODE,
  LOCALE_ID,
  NgModule,
  provideAppInitializer,
  provideZoneChangeDetection
} from '@angular/core';
import {CommonModule, DATE_PIPE_DEFAULT_OPTIONS, NgOptimizedImage, registerLocaleData} from "@angular/common";
import {BrowserModule} from '@angular/platform-browser';
import {BrowserAnimationsModule} from '@angular/platform-browser/animations';
import {AppRoutingModule} from './app-routing.module';
import {AppComponent} from './app.component';
import {FontAwesomeModule} from '@fortawesome/angular-fontawesome';
import {HomeComponent} from './pages/home/home.component';
import {HeroSectionComponent} from './pages/components/hero-section/hero-section.component';
import {NavbarComponent} from './pages/components/navbar/navbar.component';
import {FooterComponent} from './pages/components/footer/footer.component';
import {AboutComponent} from './pages/components/about/about.component';
import {ExperienceComponent} from './pages/components/experience/experience.component';
import {AnimationLottieComponent} from './shared/components/animation-lottie/animation-lottie.component';
import {LottieComponent, provideLottieOptions} from 'ngx-lottie';
import {SkillsComponent} from './pages/components/skills/skills.component';
import {ProjectsComponent} from './pages/components/projects/projects.component';
import {EducationComponent} from './pages/components/education/education.component';
import {ContactComponent} from './pages/components/contact/contact.component';
import {TurnstileComponent} from './shared/components/turnstile/turnstile.component';
import {ProjectCardComponent} from './shared/components/project-card/project-card.component';
import {provideTranslateLoader, provideTranslateService, TranslateModule} from '@ngx-translate/core';
import {provideHttpClient, withXhr} from '@angular/common/http';
import {ApiTranslateLoader} from './core/i18n/api-translate.loader';
import {initializeAppConfig} from '../utils/functions/initialize';
import localePt from '@angular/common/locales/pt';
import localeEn from '@angular/common/locales/en';
import player from 'lottie-web';
import {ScrollToTopComponent} from './shared/components/scroll-to-top/scroll-to-top.component';
import {SectionTitleComponent} from './shared/components/section-title/section-title.component';
import {StatusBarComponent} from './shared/components/status-bar/status-bar.component';
import {CommandPaletteComponent} from './shared/components/command-palette/command-palette.component';
import {TipToastComponent} from './shared/components/tip-toast/tip-toast.component';
import {Highlight, provideHighlightOptions} from 'ngx-highlightjs';

registerLocaleData(localePt, 'pt');
registerLocaleData(localeEn, 'en');

@NgModule({
  declarations: [
    AppComponent,
    HomeComponent,
    HeroSectionComponent,
    NavbarComponent,
    FooterComponent,
    AboutComponent,
    ExperienceComponent,
    AnimationLottieComponent,
    SkillsComponent,
    ProjectsComponent,
    EducationComponent,
    AcademicComponent,
    ResumeProgressComponent,
    ContactComponent,
    ProjectCardComponent,
    ScrollToTopComponent,
    SectionTitleComponent,
    StatusBarComponent,
    CommandPaletteComponent,
    TipToastComponent
  ],
  imports: [
    TurnstileComponent,
    BrowserModule,
    CommonModule,
    BrowserAnimationsModule,
    AppRoutingModule,
    FontAwesomeModule,
    NgOptimizedImage,
    LottieComponent,
    TranslateModule.forRoot({
      fallbackLang: 'pt'
    }),
    Highlight,
  ],
  providers: [
    {
      provide: DATE_PIPE_DEFAULT_OPTIONS,
      useValue: {dateFormat: 'shortDate'}
    },
    {
      provide: DEFAULT_CURRENCY_CODE,
      useValue: 'BRL'
    },
    {
      provide: LOCALE_ID,
      useValue: 'pt'
    },
    provideHttpClient(withXhr()),
    provideZoneChangeDetection({eventCoalescing: true}),
    provideLottieOptions({
      player: () => player,
    }),
    provideTranslateService({
      loader: provideTranslateLoader(ApiTranslateLoader),
    }),
    provideHighlightOptions({
      fullLibraryLoader: () => import('highlight.js'),
      themePath: 'highlight.js/styles/tokyo-night-dark.css'
    }),
    // avisos de dev sobre tamanho de imagem: as prévias do painel mostram imagens grandes em miniatura
    {provide: IMAGE_CONFIG, useValue: {disableImageSizeWarning: true, disableImageLazyLoadWarning: true}},
    provideAppInitializer(initializeAppConfig)
  ],
  bootstrap: [AppComponent]
})
export class AppModule {
}
