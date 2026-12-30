'use client';

import { useEffect } from 'react';
import { useForm, type DefaultValues, type FieldValues, type Path } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Spinner } from '@/components/common/Spinner';

// ── Shared primitives ────────────────────────────────────────────────────────

export const fieldCls = 'w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40';

export function SettingsSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-border">
        <p className="text-[14px] font-semibold text-foreground">{title}</p>
        {description && <p className="text-[12px] text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <div className="px-5 py-4 space-y-4">{children}</div>
    </div>
  );
}

export function FieldRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="sm:flex-shrink-0 sm:w-56">
        <p className="text-[13px] font-medium text-foreground">{label}</p>
        {description && <p className="text-[11px] text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <div className="min-w-0 sm:flex-1">{children}</div>
    </div>
  );
}

// ── Generic settings form hook ────────────────────────────────────────────────

interface UseSettingsFormProps<T extends FieldValues> {
  data: T | undefined;
  isLoading: boolean;
  onSave: (values: T) => Promise<T>;
}

export function useSettingsForm<T extends FieldValues>({ data, isLoading, onSave }: UseSettingsFormProps<T>) {
  const form = useForm<T>({ defaultValues: data as DefaultValues<T> });

  useEffect(() => {
    if (data) form.reset(data as DefaultValues<T>);
  }, [data]);

  async function handleSave(values: T) {
    try {
      await onSave(values);
      toast.success('Settings saved');
    } catch (error) {
      const message = typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : 'Failed to save settings';
      toast.error(message);
    }
  }

  return { form, handleSave, isLoading };
}

// ── SaveBar ───────────────────────────────────────────────────────────────────
export function SaveBar({ isDirty, isSubmitting }: { isDirty: boolean; isSubmitting: boolean }) {
  if (!isDirty && !isSubmitting) return null;
  return (
    <div className="sticky bottom-0 left-0 right-0 z-10 flex items-center justify-between gap-4 px-5 py-3 bg-card border-t border-border shadow-lg rounded-b-xl">
      <p className="text-[13px] text-muted-foreground">You have unsaved changes</p>
      <Button type="submit" size="sm" disabled={isSubmitting}>
        {isSubmitting ? <><Spinner size="sm" className="mr-2" />Saving…</> : 'Save Changes'}
      </Button>
    </div>
  );
}


export function SettingsLoadError({ retry }: { retry: () => void }) {
  return <div role="alert" className="rounded-xl border border-border bg-card p-5 space-y-3 max-w-2xl">
    <p className="text-sm">Could not load saved settings. Try again before making changes.</p>
    <Button type="button" variant="outline" onClick={retry}>Try again</Button>
  </div>;
}
