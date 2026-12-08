import { DOCUMENT } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { provideTranslocoLocale, TranslocoLocaleService } from '@jsverse/transloco-locale';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import english from '../../../assets/i18n/en.json';
import chinese from '../../../assets/i18n/zh.json';
import simplified from '../../../assets/i18n/zh_cn.json';
import taiwan from '../../../assets/i18n/zh_tw.json';
import hongKong from '../../../assets/i18n/zh_hk.json';
import macau from '../../../assets/i18n/zh_mo.json';
import singapore from '../../../assets/i18n/zh_sg.json';
import arabic from '../../../assets/i18n/ar.json';
import hebrew from '../../../assets/i18n/he.json';
import { FooterComponent } from '../footer/footer.component';
import { GameFormComponent } from '../game-form/game-form.component';
import { LanguageService } from './language.service';

@Component({
  imports: [GameFormComponent, FooterComponent],
  template: '<shpp-game-form /><shpp-footer />'
})
class LanguagePageComponent {}

const storageKey = 'planning-poker.language';
let originalLanguage: string;
let originalDirection: string;

beforeEach(() => {
  originalLanguage = document.documentElement.lang;
  originalDirection = document.documentElement.dir;
  localStorage.removeItem(storageKey);
  TestBed.configureTestingModule({
    imports: [LanguagePageComponent, TranslocoTestingModule.forRoot({
      langs: { en: english, zh: chinese, zh_cn: simplified, zh_tw: taiwan, zh_hk: hongKong, zh_mo: macau, zh_sg: singapore, ar: arabic, he: hebrew },
      translocoConfig: {
        availableLangs: ['en', 'zh', 'zh_tw', 'zh_hk', 'zh_mo', 'zh_cn', 'zh_sg', 'ar', 'he'], defaultLang: 'en', fallbackLang: 'en', reRenderOnLangChange: true
      },
      preloadLangs: true
    })],
    providers: [provideTranslocoLocale({ langToLocaleMapping: { en: 'en-US', zh: 'zh-TW', zh_tw: 'zh-TW', zh_hk: 'zh-HK', zh_mo: 'zh-MO', zh_cn: 'zh-CN', zh_sg: 'zh-SG' } })]
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(storageKey);
  document.documentElement.lang = originalLanguage;
  document.documentElement.dir = originalDirection;
});

async function openPage(browserLanguage: string) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([browserLanguage]);
  TestBed.inject(LanguageService).initialize();
  const fixture = TestBed.createComponent(LanguagePageComponent);
  await fixture.whenStable();
  return fixture;
}

describe('Taiwan Traditional Chinese', () => {
  it.each(['zh', 'zh-Hant', 'zh-Hant-CN', 'zh-Hant-SG'])('shows Chinese controls for %s and uses the Taiwan locale', async browserLanguage => {
    const fixture = await openPage(browserLanguage);
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('房間名稱');
    expect(host.textContent).toContain('建立房間');
    expect(host.textContent).toContain('Fibonacci');
    expect(host.querySelector<HTMLSelectElement>('#language-select')!.value).toBe('zh');
    expect(document.documentElement.lang).toBe('zh-Hant-TW');
    expect(TestBed.inject(TranslocoLocaleService).getLocale()).toBe('zh-TW');
    expect(TestBed.inject(TranslocoService).translate('errors.disconnect', { reason: 'offline', delay: 5 }))
      .toContain('將在 5 秒後重新連線');
  });

  it('preserves the browser region for existing non-Chinese languages', async () => {
    await openPage('en-GB');
    expect(TestBed.inject(TranslocoLocaleService).getLocale()).toBe('en-GB');
  });

  it('switches the actual form to Chinese and restores the preference over an English browser', async () => {
    const fixture = await openPage('en-US');
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain("Game's name");
    const select = host.querySelector<HTMLSelectElement>('#language-select')!;
    select.value = 'zh';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(host.textContent).toContain('房間名稱');
    expect(host.textContent).not.toContain("Game's name");
    expect(localStorage.getItem(storageKey)).toBe('zh');
    TestBed.inject(TranslocoService).setActiveLang('en');
    TestBed.inject(LanguageService).initialize();
    await fixture.whenStable();
    expect(host.querySelector<HTMLSelectElement>('#language-select')!.value).toBe('zh');
    expect(host.textContent).toContain('房間名稱');
    expect(document.documentElement.lang).toBe('zh-Hant-TW');
  });

  it('uses English for an unsupported browser language without requesting a missing translation', async () => {
    const fixture = await openPage('zz-ZZ');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('en');
    expect(fixture.nativeElement.textContent).toContain("Game's name");
    expect(document.documentElement.lang).toBe('en');
  });

  it('still switches language when browser storage is blocked', async () => {
    const storage = TestBed.inject(DOCUMENT).defaultView!.localStorage;
    vi.spyOn(Object.getPrototypeOf(storage), 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Object.getPrototypeOf(storage), 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const fixture = await openPage('zh-TW');
    expect(fixture.nativeElement.textContent).toContain('房間名稱');
    TestBed.inject(LanguageService).selectLanguage('en');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Game's name");
  });
});

describe('Simplified Chinese and saved preferences', () => {
  it.each(['zh-CN', 'zh-Hans', 'zh-Hans-CN', 'zh-Hans-TW', 'zh-Hans-HK'])(
    'uses Simplified Chinese controls and the China locale for %s', async browserLanguage => {
      const fixture = await openPage(browserLanguage);
      const host: HTMLElement = fixture.nativeElement;
      expect(host.textContent).toContain('创建房间');
      expect(host.querySelector<HTMLSelectElement>('#language-select')!.value).toBe('zh_cn');
      expect(document.documentElement.lang).toBe('zh-Hans-CN');
      expect(TestBed.inject(TranslocoLocaleService).getLocale()).toBe('zh-CN');
      expect(TestBed.inject(TranslocoService).translate('errors.disconnect', { reason: 'offline', delay: 5 }))
        .toContain('将在 5 秒后重新连接');
    }
  );

  it('keeps the existing zh preference as Taiwan Traditional Chinese over a China browser', async () => {
    localStorage.setItem(storageKey, 'zh');
    const fixture = await openPage('zh-CN');
    expect(fixture.nativeElement.textContent).toContain('建立房間');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('zh');
    expect(TestBed.inject(TranslocoLocaleService).getLocale()).toBe('zh-TW');
  });

  it('switches between both Chinese translations and restores a Simplified Chinese preference', async () => {
    const fixture = await openPage('zh-TW');
    const host: HTMLElement = fixture.nativeElement;
    const select = host.querySelector<HTMLSelectElement>('#language-select')!;
    expect(host.textContent).toContain('建立房間');
    expect([...select.options].map(option => option.text)).toContain('繁體中文（台灣）');
    expect([...select.options].map(option => option.text)).toContain('简体中文（中国）');
    select.value = 'zh_cn';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(host.textContent).toContain('创建房间');
    expect(host.textContent).not.toContain('建立房間');
    expect(localStorage.getItem(storageKey)).toBe('zh_cn');
    TestBed.inject(TranslocoService).setActiveLang('en');
    TestBed.inject(LanguageService).initialize();
    await fixture.whenStable();
    expect(host.textContent).toContain('创建房间');
    expect(TestBed.inject(TranslocoService).getActiveLang()).toBe('zh_cn');
    expect(document.documentElement.lang).toBe('zh-Hans-CN');
  });

  it.each(['ar', 'he'])('uses right-to-left text for %s and resets direction after switching', async language => {
    const fixture = await openPage(language);
    expect(document.documentElement.dir).toBe('rtl');
    expect(fixture.nativeElement.textContent).toContain(
      language === 'ar' ? 'إنشاء جلسة جديدة' : 'יצירת מפגש חדש');
    TestBed.inject(LanguageService).selectLanguage('en');
    await fixture.whenStable();
    expect(document.documentElement.dir).toBe('ltr');
    expect(fixture.nativeElement.textContent).toContain("Game's name");
  });
});

describe('Chinese regional variants', () => {
  it.each([
    ['zh-TW', 'zh_tw', 'zh-TW', 'zh-Hant-TW', '估點牌組'],
    ['zh_tw', 'zh_tw', 'zh-TW', 'zh-Hant-TW', '估點牌組'],
    ['zh-Hant-TW', 'zh_tw', 'zh-TW', 'zh-Hant-TW', '估點牌組'],
    ['zh-HK', 'zh_hk', 'zh-HK', 'zh-Hant-HK', '估算牌組'],
    ['zh_hk', 'zh_hk', 'zh-HK', 'zh-Hant-HK', '估算牌組'],
    ['zh-Hant-HK', 'zh_hk', 'zh-HK', 'zh-Hant-HK', '估算牌組'],
    ['zh-MO', 'zh_mo', 'zh-MO', 'zh-Hant-MO', '估算牌組'],
    ['zh_mo', 'zh_mo', 'zh-MO', 'zh-Hant-MO', '估算牌組'],
    ['zh-Hant-MO', 'zh_mo', 'zh-MO', 'zh-Hant-MO', '估算牌組'],
    ['zh-SG', 'zh_sg', 'zh-SG', 'zh-Hans-SG', '估算卡组'],
    ['zh_sg', 'zh_sg', 'zh-SG', 'zh-Hans-SG', '估算卡组'],
    ['zh-Hans-SG', 'zh_sg', 'zh-SG', 'zh-Hans-SG', '估算卡组']
  ])('loads the correct regional form for %s', async (browser, selected, locale, htmlLang, deckLabel) => {
    const fixture = await openPage(browser);
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain(deckLabel);
    expect(host.querySelector<HTMLSelectElement>('#language-select')!.value).toBe(selected);
    expect(TestBed.inject(TranslocoLocaleService).getLocale()).toBe(locale);
    expect(document.documentElement.lang).toBe(htmlLang);
  });

  it.each([
    ['zh', 'zh-TW', '估點牌組'],
    ['zh_tw', 'zh-TW', '估點牌組'],
    ['zh_hk', 'zh-HK', '估算牌組'],
    ['zh_mo', 'zh-MO', '估算牌組'],
    ['zh_cn', 'zh-CN', '估点牌组'],
    ['zh_sg', 'zh-SG', '估算卡组']
  ])('keeps %s distinct after selecting and restoring the saved preference', async (selected, locale, deckLabel) => {
    const fixture = await openPage('en-US');
    const host: HTMLElement = fixture.nativeElement;
    const select = host.querySelector<HTMLSelectElement>('#language-select')!;
    select.value = selected;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(host.textContent).toContain(deckLabel);
    expect(localStorage.getItem(storageKey)).toBe(selected);
    TestBed.inject(TranslocoService).setActiveLang('en');
    TestBed.inject(LanguageService).initialize();
    await fixture.whenStable();
    expect(host.querySelector<HTMLSelectElement>('#language-select')!.value).toBe(selected);
    expect(TestBed.inject(TranslocoLocaleService).getLocale()).toBe(locale);
    expect(host.textContent).toContain(deckLabel);
  });
});
