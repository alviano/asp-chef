import { render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import UpdatedNotice from './UpdatedNotice.svelte';

const state = vi.hoisted(() => ({ updated: { current: false } }));
vi.mock('$app/state', () => state);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const notice = () => screen.queryByTestId('UpdatedNotice');

it('is not shown without a new version', () => {
    state.updated.current = false;
    render(UpdatedNotice, { reload: vi.fn() });
    expect(notice()).toBeNull();
});

it('reloads only when asked', async () => {
    state.updated.current = true;
    const reload = vi.fn();
    render(UpdatedNotice, { reload });
    await vi.advanceTimersByTimeAsync(7 * 24 * 60 * 60 * 1000);
    expect(notice()).toHaveTextContent('A new version of ASP Chef is available.');
    expect(reload).not.toHaveBeenCalled();
    screen.getByRole('button', { name: 'Reload' }).click();
    expect(reload).toHaveBeenCalledOnce();
});

it('comes back the day after "Later"', async () => {
    state.updated.current = true;
    const reload = vi.fn();
    render(UpdatedNotice, { reload });
    screen.getByRole('button', { name: 'Later' }).click();
    await vi.advanceTimersByTimeAsync(23 * 60 * 60 * 1000);
    expect(notice()).toBeNull();
    await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);
    expect(notice()).not.toBeNull();
    expect(reload).not.toHaveBeenCalled();
});
