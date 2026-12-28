import { expect, it } from 'vitest';
import { lock_worker } from './lock_worker';

it('the worker has nothing of the origin of the app', () => {
    class Navigator { get serviceWorker() { return {}; } get storage() { return {}; } }
    class Scope { get indexedDB() { return {}; } get caches() { return {}; } }
    const scope: any = Object.assign(new Scope(), { navigator: new Navigator(), Worker: class {}, BroadcastChannel: class {},
        URL: class { static createObjectURL() { return 'blob:'; } }, fetch: () => 1 });
    lock_worker(scope);
    expect([scope.indexedDB, scope.caches, scope.Worker, scope.BroadcastChannel, scope.URL.createObjectURL, scope.navigator.serviceWorker, scope.navigator.storage])
        .toEqual(Array(7).fill(undefined));
    expect(scope.fetch()).toBe(1);
    expect(() => lock_worker(Object.defineProperty(scope, 'Worker', { value: 1 }))).toThrow();
});
