import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { loadRecords } from '@/lib/service-data';
import source from '../../service-usage.json';
import Dashboard from './dashboard';

describe('dashboard data quality panel', () => {
  it('starts collapsed and exposes findings when requested', () => {
    const { records, quality } = loadRecords(source);
    render(<Dashboard records={records} quality={quality} />);

    const toggle = screen.getByRole('button', { name: 'Inspect findings' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Data quality findings' })).not.toBeInTheDocument();

    fireEvent.click(toggle);

    expect(screen.getByRole('button', { name: 'Hide details' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Data quality findings' })).toBeInTheDocument();
    expect(screen.getByText(/Payments API · Oct 19/)).toBeInTheDocument();
    expect(screen.getByText(/Web Gateway · Oct 19/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(screen.queryByRole('region', { name: 'Data quality findings' })).not.toBeInTheDocument();
  });
});
