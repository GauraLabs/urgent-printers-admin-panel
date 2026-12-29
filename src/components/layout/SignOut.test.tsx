import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AdminSidebar } from './AdminSidebar';
import { MobileSidebar } from './MobileSidebar';
import { SIGN_OUT_CAP_MS } from '@/hooks/useSignOut';
import { logoutUser } from '@/lib/api/auth';
import { useAuthStore } from '@/store/authStore';
import { toast } from 'sonner';
import type { AdminUser } from '@/types';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/auth', () => ({ logoutUser: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('./SidebarNav', () => ({ SidebarNav: () => null }));
vi.mock('@/components/common/Logo', () => ({ Logo: () => null }));

const mocked = vi.mocked(logoutUser);
const user = { id: '1', name: 'Test Admin', role: 'super_admin', permissions: [] } as unknown as AdminUser;

const flush = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  useAuthStore.setState({ user, token: 't', isAuthenticated: true });
});

afterEach(() => vi.useRealTimers());

describe.each([
  ['desktop sidebar', () => { render(<AdminSidebar />); }],
  ['mobile sidebar', () => {
    render(<MobileSidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
  }],
])('sign out in the %s', (_name, mount) => {
  const click = () => fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

  it('stays pending and ignores a second click until the server answers', async () => {
    let finish: () => void = () => {};
    mocked.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    mount();
    click();
    const button = screen.getByRole('button', { name: 'Signing out' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button.querySelector('.animate-spin')).not.toBeNull();
    fireEvent.click(button);
    expect(mocked).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    finish();
    await flush();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(replace).toHaveBeenCalledWith('/login');
  });

  it('signs the device out when the server call fails', async () => {
    mocked.mockRejectedValue(new Error('offline'));
    mount();
    click();
    await flush();
    expect(useAuthStore.getState()).toMatchObject({ user: null, token: null, isAuthenticated: false });
    expect(replace).toHaveBeenCalledWith('/login');
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('stops waiting for a hung server at the cap', async () => {
    mocked.mockReturnValue(new Promise<void>(() => {}));
    mount();
    click();
    await flush(SIGN_OUT_CAP_MS - 1);
    expect(replace).not.toHaveBeenCalled();
    await flush(1);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
