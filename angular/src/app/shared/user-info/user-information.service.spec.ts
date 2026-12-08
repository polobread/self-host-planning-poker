import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserInformationService } from './user-information.service';

function storage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); }
  } as Storage;
}

beforeEach(() => {
  localStorage.removeItem('isSpectator');
  sessionStorage.removeItem('isSpectator');
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem('isSpectator');
  sessionStorage.removeItem('isSpectator');
});

describe('Spectator role per tab', () => {
  it('keeps C as a player and C in a copied tab as spectator after both reload', () => {
    const playerTab = storage();
    const observerTab = storage({ isSpectator: 'false' });
    let activeTab = playerTab;
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => activeTab);
    const player = new UserInformationService();
    expect(player.isSpectator()).toBe(false);
    activeTab = observerTab;
    const observer = new UserInformationService();
    observer.setSpectator(true);
    expect(localStorage.getItem('isSpectator')).toBe('true');
    expect(new UserInformationService().isSpectator()).toBe(true);
    activeTab = playerTab;
    expect(new UserInformationService().isSpectator()).toBe(false);
    player.setSpectator(false);
    activeTab = observerTab;
    expect(new UserInformationService().isSpectator()).toBe(true);
  });

  it('uses the existing saved preference for a new tab and then snapshots its role', () => {
    localStorage.setItem('isSpectator', 'true');
    expect(new UserInformationService().isSpectator()).toBe(true);
    localStorage.setItem('isSpectator', 'false');
    expect(new UserInformationService().isSpectator()).toBe(true);
  });

  it('keeps joining and changing role working when session storage is blocked', () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new Error('blocked'); });
    localStorage.setItem('isSpectator', 'true');
    const user = new UserInformationService();
    expect(user.isSpectator()).toBe(true);
    user.setSpectator(false);
    expect(user.isSpectator()).toBe(false);
    expect(localStorage.getItem('isSpectator')).toBe('false');
  });
});
