import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Select, SelectTrigger, SelectValue } from '@/components/ui/select';
import { selectLabel } from './selectLabel';

function Trigger({ value, labels }: { value: string; labels: Record<string, string> }) {
  return (
    <Select value={value}>
      <SelectTrigger aria-label="Pick">
        <SelectValue>{selectLabel(labels, { placeholder: 'Choose one' })}</SelectValue>
      </SelectTrigger>
    </Select>
  );
}

describe('selectLabel', () => {
  it('shows the placeholder while nothing is selected', () => {
    render(<Trigger value="" labels={{}} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Choose one');
  });

  it('shows the label once options arrive after the value', () => {
    const { rerender } = render(<Trigger value="7" labels={{}} />);
    rerender(<Trigger value="7" labels={{ '7': 'Banners' }} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Banners');
  });

  it('puts a value with no option into words instead of going blank', () => {
    render(<Trigger value="ready_to_dispatch" labels={{}} />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Ready to dispatch');
  });

  it('prefers the given text for a missing value', () => {
    expect(render(<>{selectLabel({}, { missing: 'Unknown courier' })('9')}</>).container).toHaveTextContent('Unknown courier');
  });
});
