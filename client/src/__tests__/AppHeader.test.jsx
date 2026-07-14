import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';

describe('AppHeader', () => {
  test('renders a nav link to /dashboard', () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: /dashboard/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/dashboard');
  });

  test('opens the dashboard in a new tab, not in-app navigation', () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: /dashboard/i });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  test('renders nothing while already on /dashboard', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppHeader />
      </MemoryRouter>
    );

    expect(container).toBeEmptyDOMElement();
  });
});
