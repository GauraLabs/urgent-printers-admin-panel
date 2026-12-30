import { beforeEach, describe, expect, it } from 'vitest';
import { loginUrl, postLoginPath, safeRedirectPath } from './redirect';

const ORIGIN = 'https://admin.example.com';

beforeEach(() => window.history.replaceState(null, '', '/'));

describe('safeRedirectPath', () => {
  it.each([
    '/orders/123',
    '/communications/inbox?conversation=45',
    '/products?q=a%2Fb&stock=out',
    '/products?q=%2F%2Fevil.com',
    '/orders/123#notes',
    '/loginhistory',
  ])('accepts %s', (path) => {
    expect(safeRedirectPath(path, ORIGIN)).toBe(path);
  });

  it.each([
    null,
    '',
    'orders/123',
    'https://evil.com',
    'https://admin.example.com/orders',
    'javascript:alert(1)',
    ' /orders',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '/orders\\..\\evil',
    '/\t/evil.com',
    '/\n/evil.com',
    '/orders\r',
    '/orders\u0000',
    '/orders?q=a\nb',
    '%2F%2Fevil.com',
    '/%2Fevil.com',
    '/%2F%2Fevil.com',
    '/%252Fevil.com',
    '/%5Cevil.com',
    '/%255Cevil.com',
    '/%09/evil.com',
    '/%0a/evil.com',
    '/..//evil.com',
    '/%2e%2e//evil.com',
    '/a/..%2F..%2F/evil.com',
    '/orders/%E0%A4%A',
    '/login',
    '/login/',
    '/login?redirect=%2Forders',
    '/Login',
    '/%6Cogin',
    '/x/../login',
  ])('falls back to the dashboard for %j', (path) => {
    expect(safeRedirectPath(path, ORIGIN)).toBe('/dashboard');
  });
});

describe('loginUrl and postLoginPath', () => {
  it('round-trips the open page with its query', () => {
    window.history.replaceState(null, '', '/communications/inbox?conversation=45&tab=a%26b');
    const url = loginUrl();
    expect(url.startsWith('/login?redirect=')).toBe(true);
    window.history.replaceState(null, '', url);
    expect(postLoginPath()).toBe('/communications/inbox?conversation=45&tab=a%26b');
  });

  it.each(['/dashboard', '/login', '/'])('keeps the URL plain or harmless from %s', (path) => {
    window.history.replaceState(null, '', path);
    expect(loginUrl()).toBe(path === '/' ? '/login?redirect=%2F' : '/login');
  });

  it('defaults to the dashboard without a parameter', () => {
    window.history.replaceState(null, '', '/login');
    expect(postLoginPath()).toBe('/dashboard');
  });
});
