import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { getBrowserCultureLang, TranslocoService } from '@jsverse/transloco';
import { TranslocoLocaleService } from '@jsverse/transloco-locale';

const storageKey = 'planning-poker.language';
const chineseLanguages: Record<string, { label: string; locale: string; htmlLang: string }> = {
  zh: { label: '繁體中文（台灣，預設）', locale: 'zh-TW', htmlLang: 'zh-Hant-TW' },
  zh_tw: { label: '繁體中文（台灣）', locale: 'zh-TW', htmlLang: 'zh-Hant-TW' },
  zh_hk: { label: '繁體中文（香港）', locale: 'zh-HK', htmlLang: 'zh-Hant-HK' },
  zh_mo: { label: '繁體中文（澳門）', locale: 'zh-MO', htmlLang: 'zh-Hant-MO' },
  zh_cn: { label: '简体中文（中国）', locale: 'zh-CN', htmlLang: 'zh-Hans-CN' },
  zh_sg: { label: '简体中文（新加坡）', locale: 'zh-SG', htmlLang: 'zh-Hans-SG' }
};

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(TranslocoLocaleService);

  readonly languages = this.transloco.getAvailableLangs().map(language => {
    const id = typeof language === 'string' ? language : language.id;
    return {
      id,
      label: chineseLanguages[id]?.label ?? new Intl.DisplayNames([id], { type: 'language' }).of(id) ?? id
    };
  });

  get activeLanguage(): string {
    return this.transloco.getActiveLang();
  }

  initialize(): void {
    let saved: string | null = null;
    try {
      saved = this.document.defaultView?.localStorage.getItem(storageKey) ?? null;
    } catch {
      // Browser privacy settings may disable local storage.
    }
    const browserCulture = getBrowserCultureLang() ?? 'en';
    const browserLanguage = this.resolveLanguage(browserCulture);
    const savedLanguage = saved ? this.resolveLanguage(saved) : undefined;
    this.selectLanguage(savedLanguage ?? browserLanguage ?? 'en', false);
    if (!savedLanguage && browserLanguage && !chineseLanguages[browserLanguage]) {
      this.locale.setLocale(browserCulture);
    }
  }

  selectLanguage(language: string, persist = true): void {
    const selected = this.resolveLanguage(language) ?? 'en';
    const chinese = chineseLanguages[selected];
    this.transloco.setActiveLang(selected);
    this.locale.setLocale(chinese?.locale ?? selected);
    this.document.documentElement.lang = chinese?.htmlLang ?? selected;
    this.document.documentElement.dir = ['ar', 'he'].includes(selected) ? 'rtl' : 'ltr';
    if (persist) {
      try {
        this.document.defaultView?.localStorage.setItem(storageKey, selected);
      } catch {
        // Language switching still works without persistent storage.
      }
    }
  }

  private resolveLanguage(language: string): string | undefined {
    const parts = language.toLowerCase().replace(/_/g, '-').split('-');
    if (parts[0] === 'zh') {
      const region = parts.find(part => ['tw', 'hk', 'mo', 'cn', 'sg'].includes(part));
      const simplifiedRegion = region === 'cn' || region === 'sg';
      let selected = region ? `zh_${region}` : 'zh';
      // An explicit script takes priority when it conflicts with the region.
      if (parts.includes('hans') && !simplifiedRegion) {
        selected = 'zh_cn';
      } else if (parts.includes('hant') && simplifiedRegion) {
        selected = 'zh';
      }
      return this.isAvailable(selected) ? selected : undefined;
    }
    return this.isAvailable(parts[0]) ? parts[0] : undefined;
  }

  private isAvailable(language: string): boolean {
    return this.languages.some(item => item.id === language);
  }
}
