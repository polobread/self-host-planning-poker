import { PathLocationStrategy } from '@angular/common';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../shared/toast/toast.service';
import { UserInformationService } from '../shared/user-info/user-information.service';
import { CurrentGameService } from './current-game.service';

const mocks = vi.hoisted(() => ({
  socket: {
    connected: false,
    on: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), emit: vi.fn(), emitWithAck: vi.fn()
  },
  managerOn: vi.fn(), managerOptions: vi.fn()
}));

vi.mock('socket.io-client', () => ({
  Manager: class {
    constructor(_url: string, options: unknown) { mocks.managerOptions(options); }
    on = mocks.managerOn;
    socket() { return mocks.socket; }
  }
}));

const storageKey = 'planning-poker-client-id';
const route = { params: { gameId: 'room' } } as unknown as ActivatedRouteSnapshot;
const home = { toString: () => '/' };
let user: UserInformationService;
const router = { parseUrl: vi.fn(() => home), navigateByUrl: vi.fn() };

function service() {
  user = new UserInformationService();
  user.setName('Player');
  return new CurrentGameService(
    router as unknown as Router, user,
    { selectTranslate: () => of('message') } as unknown as TranslocoService,
    { show: vi.fn() } as unknown as ToastService,
    { getBaseHref: () => '/poker/' } as PathLocationStrategy
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.removeItem(storageKey);
  sessionStorage.removeItem('isSpectator');
  mocks.socket.connected = false;
  mocks.socket.connect.mockReturnValue(mocks.socket);
  mocks.socket.emitWithAck.mockResolvedValue({ name: 'Room', deck: 'FIBONACCI', revealed: false, playerId: 'player' });
});

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.removeItem(storageKey);
  sessionStorage.removeItem('isSpectator');
  localStorage.removeItem('name');
  localStorage.removeItem('isSpectator');
});

describe('Room connection identity', () => {
  it('gives new and copied tabs distinct identities and closes the transport on reload', async () => {
    sessionStorage.setItem(storageKey, 'copied-storage-from-opener');
    await service().canActivate(route);
    const firstJoin = mocks.socket.emitWithAck.mock.calls[0][1];
    await service().canActivate(route);
    expect(mocks.socket.emitWithAck.mock.calls[1][1].clientId).not.toBe(firstJoin.clientId);
    expect(firstJoin.clientId).toMatch(/^[0-9a-f]{32}$/);
    expect(firstJoin.clientId).not.toBe(user.getPlayerId());
    expect(mocks.managerOptions).toHaveBeenCalledWith(expect.objectContaining({ closeOnBeforeunload: true }));
  });

  it('can still join when session storage is blocked', async () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new Error('blocked'); });
    expect(await service().canActivate(route)).toBe(true);
    expect(mocks.socket.emitWithAck.mock.calls[0][1].clientId).toMatch(/^[0-9a-f]{32}$/);
  });

  it('rejoins on reconnect with the same tab and current role, and stops after leaving', async () => {
    const current = service();
    const connected = mocks.socket.on.mock.calls.find(([event]) => event === 'connect')![1];
    connected();
    expect(mocks.socket.emitWithAck).not.toHaveBeenCalled();
    await current.canActivate(route);
    const token = mocks.socket.emitWithAck.mock.calls[0][1].clientId;
    user.setSpectator(true);
    connected();
    await Promise.resolve();
    expect(mocks.socket.emitWithAck.mock.calls[1]).toEqual(['join', {
      game: 'room', name: 'Player', spectator: true, clientId: token
    }]);
    current.leave();
    connected();
    expect(mocks.socket.emitWithAck).toHaveBeenCalledTimes(2);
  });

  it('disconnects and returns home when joining times out', async () => {
    mocks.socket.emitWithAck.mockRejectedValue(new Error('timeout'));
    const current = service();
    expect(await current.canActivate(route)).toBe(home);
    expect(mocks.socket.disconnect).toHaveBeenCalledOnce();
  });
});
