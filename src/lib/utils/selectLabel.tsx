import type { ReactNode } from 'react';

interface SelectLabelOptions {
  placeholder?: ReactNode;
  /** Shown for a value with no matching option; defaults to the value in words. */
  missing?: string;
}

function inWords(value: string): string {
  const words = value.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Render function for `<SelectValue>`: Base UI shows the raw value without one. */
export function selectLabel(
  labels: Readonly<Record<string, string>>,
  { placeholder, missing }: SelectLabelOptions = {},
) {
  return function renderSelected(value: string | null) {
    const label = !value
      ? placeholder
      : Object.hasOwn(labels, value) ? labels[value] : (missing ?? inWords(value));
    return <span className="truncate">{label}</span>;
  };
}
