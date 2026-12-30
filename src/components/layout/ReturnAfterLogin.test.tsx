import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { AuthGuard } from './AuthGuard';
import { AdminSidebar } from './AdminSidebar';
import AuthLayout from '@/app/(auth)/layout';
import LoginPage from '@/app/(auth)/login/page';
import { apiClient } from '@/lib/api/client';
import { loginUser, logoutUser, refreshSession } from '@/lib/api/auth';
import { markSignedOut, useAuthStore, wasSignedOut } from '@/store/authStore';
import type { AdminUser } from '@/types';

const replace = vi.fn();
const router = { replace };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/api/auth', () => ({ loginUser: vi.fn(), logoutUser: vi.fn(), refreshSession: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('./SidebarNav', () => ({ SidebarNav: () => null }));
vi.mock('@/components/common/Logo', () => ({ Logo: () => null }));

const user = { id: '1', name: 'Test Admin', role: 'super_admin', permissions: [] } as unknown as AdminUser;
const WANTED = '/communications/inbox?conversation=45';
const LOGIN_WANTED = `/login?redirect=${encodeURIComponent(WANTED)}`;
const open = (url: string) => window.history.replaceState(null, '', url);
const signedIn = (token: string | null = 't') =>
  useAuthStore.setState({ user, token, isAuthenticated: true, _hasHydrated: true });
const signedOut = () =>
  useAuthStore.setState({ user: null, token: null, isAuthenticated: false, _hasHydrated: true });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  open('/');
  signedOut();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AuthGuard', () => {
  it('keeps the path and query when signed out', () => {
    open(WANTED);
    render(<AuthGuard>page</AuthGuard>);
    expect(replace).toHaveBeenCalledWith(LOGIN_WANTED);
  });

  it('keeps them when the reload refresh fails', async () => {
    open(WANTED);
    signedIn(null);
    vi.mocked(refreshSession).mockRejectedValue(new Error('expired'));
    render(<AuthGuard>page</AuthGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(LOGIN_WANTED));
  });

  it('adds nothing when the user signs out on a guarded page', async () => {
    open(WANTED);
    signedIn();
    vi.mocked(logoutUser).mockResolvedValue(undefined);
    render(<AuthGuard><AdminSidebar /></AuthGuard>);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(replace.mock.calls).toEqual([['/login']]);
    expect(wasSignedOut()).toBe(true);
  });
});

describe('after signing in', () => {
  async function submit() {
    vi.mocked(loginUser).mockResolvedValue({ user, access_token: 't' } as Awaited<ReturnType<typeof loginUser>>);
    render(<AuthLayout><LoginPage /></AuthLayout>);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(2));
  }

  it.each([
    [LOGIN_WANTED, WANTED],
    ['/login', '/dashboard'],
    ['/login?redirect=%2F%2Fevil.com', '/dashboard'],
  ])('from %s both redirects go to %s', async (url, destination) => {
    open(url);
    await submit();
    expect(replace.mock.calls).toEqual([[destination], [destination]]);
  });

  it('clears the signed-out mark', async () => {
    markSignedOut();
    await submit();
    expect(wasSignedOut()).toBe(false);
  });

  it('sends an already signed-in visitor straight on', () => {
    open(LOGIN_WANTED);
    signedIn();
    render(<AuthLayout>form</AuthLayout>);
    expect(replace).toHaveBeenCalledWith(WANTED);
  });
});

describe('expired session', () => {
  const unauthorized = async (config: InternalAxiosRequestConfig) => {
    throw new AxiosError('401', '401', config, null, { status: 401, statusText: '', data: {}, headers: {}, config });
  };

  function stubLocation() {
    const location = {
      origin: 'http://localhost:3000',
      pathname: '/communications/inbox',
      search: '?conversation=45',
      hash: '',
      href: '',
    };
    vi.stubGlobal('location', location);
    return location;
  }

  const request = () => apiClient.get('/admin/orders', { adapter: unauthorized }).catch(() => {});

  beforeEach(() => {
    vi.spyOn(axios, 'post').mockRejectedValue(new AxiosError('401'));
  });

  it('keeps the page, and a later 401 does not overwrite it', async () => {
    signedIn();
    const location = stubLocation();
    await request();
    expect(location.href).toBe(LOGIN_WANTED);
    await request();
    expect(location.href).toBe(LOGIN_WANTED);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('stays plain after a deliberate sign out in another tab', async () => {
    signedIn();
    markSignedOut();
    const location = stubLocation();
    await request();
    expect(location.href).toBe('/login');
  });

  it('leaves navigation to sign out once it has finished', async () => {
    const location = stubLocation();
    await request();
    expect(location.href).toBe('');
  });
});
