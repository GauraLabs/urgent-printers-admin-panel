import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminHeader } from './AdminHeader';

let pathname = '/';

vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('./MobileSidebar', () => ({ MobileSidebar: () => null }));
vi.mock('./ThemeToggle', () => ({ ThemeToggle: () => null }));
vi.mock('@/features/notifications/components/NotificationBell', () => ({ NotificationBell: () => null }));
vi.mock('@/features/settings/components/OrderHaltIndicator', () => ({ OrderHaltIndicator: () => null }));

describe('AdminHeader breadcrumbs', () => {
  it.each([
    ['/content/banners', 'Content'],
    ['/reports/sales', 'Reports'],
    ['/settings/general', 'Settings'],
    ['/printing-queue/dispatch/42', 'Dispatch'],
  ])('does not link a parent with no page on %s', (path, label) => {
    pathname = path;
    render(<AdminHeader />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument();
  });

  it('links a parent that has a page', () => {
    pathname = '/orders/42';
    render(<AdminHeader />);
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders');
  });
});
