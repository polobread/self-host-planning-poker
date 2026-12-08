import { enableProdMode, Injectable, Injector, inject, provideZoneChangeDetection } from '@angular/core';
import {environment} from './environments/environment';
import {AppComponent} from './app/app.component';
import { provideTranslocoLocale } from '@jsverse/transloco-locale';
import {bootstrapApplication} from '@angular/platform-browser';
import {CanActivateFn, provideRouter, Routes} from "@angular/router";
import {usernameSetGuard} from "./app/shared/user-info/username-set.service";
import { HttpClient, provideHttpClient } from "@angular/common/http";
import { provideTransloco, Translation, translocoConfig, TranslocoLoader } from '@jsverse/transloco';
import { APP_BASE_HREF, PathLocationStrategy, PlatformLocation } from '@angular/common';

// Load the game connection only when entering a room.
const canActivateGame: CanActivateFn = (route) => {
  const injector = inject(Injector);
  return import('./app/ongoing-game/current-game.service').then(({ CurrentGameService }) =>
    injector.get(CurrentGameService).canActivate(route));
};

const routes: Routes = [
  {
    path: '',
    redirectTo: 'new',
    pathMatch: 'full'
  },
  {
    path: 'new',
    loadComponent: () => import('./app/new-game/new-game-page.component'),
    title: 'Self-Host Planning Poker'
  },
  {
    path: 'game/:gameId',
    loadComponent: () => import('./app/ongoing-game/ongoing-game-page.component'),
    canActivate: [ usernameSetGuard, canActivateGame ],
    providers: [ provideHttpClient() ]
  },
  {
    path: 'set-username',
    loadComponent: () => import('./app/set-username/set-username-page.component')
  },
  {
    path: '**',
    redirectTo: 'new'
  }
];

if (environment.production) {
  enableProdMode();
}

@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  constructor(private http: HttpClient,
              private pls: PathLocationStrategy) {}

  getTranslation(lang: string) {
    return this.http.get<Translation>(`${this.pls.getBaseHref()}assets/i18n/${lang}.json`);
  }
}

bootstrapApplication(AppComponent, {
    providers: [
      provideZoneChangeDetection(),
      provideTranslocoLocale({
        langToLocaleMapping: {
          en: 'en-US',
          fr: 'fr-FR',
          zh: 'zh-TW',
          zh_tw: 'zh-TW',
          zh_hk: 'zh-HK',
          zh_mo: 'zh-MO',
          zh_cn: 'zh-CN',
          zh_sg: 'zh-SG'
        }
      }),
      provideRouter(routes),
      provideHttpClient(),
      provideTransloco({
        config: translocoConfig({
          availableLangs: ['af', 'ar', 'ca', 'cs', 'da', 'de', 'el', 'en', 'es', 'fi', 'fr', 'he', 'hu', 'it', 'ja', 'ko',
            'nl', 'no', 'pl', 'pt', 'ro', 'ru', 'sr', 'sv', 'tr', 'uk', 'vi', 'zh', 'zh_tw', 'zh_hk', 'zh_mo', 'zh_cn', 'zh_sg'],
          defaultLang: 'en',
          fallbackLang: 'en',
          reRenderOnLangChange: true,
          prodMode: environment.production,
          missingHandler: {
            useFallbackTranslation: true
          }
        }),
        loader: TranslocoHttpLoader
      }),
      {
        provide: APP_BASE_HREF,
        useFactory: (pl: PlatformLocation) => pl.getBaseHrefFromDOM(),
        deps: [PlatformLocation]
      }
    ]
})
  .catch(err => console.error(err));
