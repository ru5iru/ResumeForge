import { useState } from 'react';
import {
  createEmptyVolunteerEntry,
  createId,
  isReversedDateRange,
  MAX_RESUME_YEAR,
  MIN_RESUME_YEAR,
  type PartialDate,
  type VolunteerEntry,
} from '../../modules/core';
import { Button, Field, Input } from '../ui';

export interface VolunteerEditorProps {
  readonly entries: readonly VolunteerEntry[];
  readonly saving: boolean;
  readonly statusMessage?: string | null | undefined;
  readonly onSaveVolunteer: (next: VolunteerEntry[]) => void | Promise<void>;
}

function parseOptionalYear(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isInteger(num) ? num : undefined;
}

function parseOptionalMonth(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isInteger(num) && num >= 1 && num <= 12 ? num : undefined;
}

export function VolunteerEditor({
  entries,
  saving,
  statusMessage = null,
  onSaveVolunteer,
}: VolunteerEditorProps) {
  const [drafts, setDrafts] = useState<VolunteerEntry[]>(() => structuredClone([...entries]));
  const [error, setError] = useState<string | null>(null);

  function addEntry() {
    setDrafts((prev) => [...prev, createEmptyVolunteerEntry()]);
  }

  function removeEntry(id: string) {
    const next = drafts.filter((e) => e.id !== id);
    setDrafts(next);
    void onSaveVolunteer(next);
  }

  function moveEntry(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= drafts.length) return;
    const next = [...drafts];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    setDrafts(next);
    void onSaveVolunteer(next);
  }

  function updateEntry(id: string, patch: Partial<VolunteerEntry>) {
    setDrafts((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function updateDate(id: string, which: 'start' | 'end', yearRaw: string, monthRaw: string) {
    const year = parseOptionalYear(yearRaw);
    const month = parseOptionalMonth(monthRaw);
    const nextDate: PartialDate | undefined =
      year !== undefined ? (month !== undefined ? { year, month } : { year }) : undefined;
    setDrafts((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        const copy = { ...e };
        if (nextDate) {
          copy[which] = nextDate;
        } else {
          delete copy[which];
        }
        return copy;
      }),
    );
  }

  function addBullet(entryId: string) {
    setDrafts((prev) =>
      prev.map((e) =>
        e.id === entryId ? { ...e, bullets: [...e.bullets, { id: createId(), text: '' }] } : e,
      ),
    );
  }

  function updateBullet(entryId: string, bulletId: string, text: string) {
    setDrafts((prev) =>
      prev.map((e) =>
        e.id === entryId
          ? { ...e, bullets: e.bullets.map((b) => (b.id === bulletId ? { ...b, text } : b)) }
          : e,
      ),
    );
  }

  function removeBullet(entryId: string, bulletId: string) {
    setDrafts((prev) =>
      prev.map((e) =>
        e.id === entryId ? { ...e, bullets: e.bullets.filter((b) => b.id !== bulletId) } : e,
      ),
    );
  }

  function handleSave() {
    for (const entry of drafts) {
      if (
        entry.start &&
        (entry.start.year < MIN_RESUME_YEAR || entry.start.year > MAX_RESUME_YEAR)
      ) {
        setError(`Start year must be between ${MIN_RESUME_YEAR} and ${MAX_RESUME_YEAR}.`);
        return;
      }
      if (entry.end && (entry.end.year < MIN_RESUME_YEAR || entry.end.year > MAX_RESUME_YEAR)) {
        setError(`End year must be between ${MIN_RESUME_YEAR} and ${MAX_RESUME_YEAR}.`);
        return;
      }
      if (!entry.current && isReversedDateRange(entry.start, entry.end)) {
        setError('End date cannot be earlier than start date.');
        return;
      }
    }
    setError(null);
    void onSaveVolunteer(drafts);
  }

  return (
    <section
      aria-labelledby="volunteer-editor-heading"
      data-slot="volunteer-editor"
      className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="volunteer-editor-heading" className="m-0 text-sm font-medium text-text">
            Volunteering &amp; Leadership
          </h2>
          <p className="mt-1 mb-0 text-xs text-text-muted">
            Community roles, open-source stewardship, mentoring, and leadership activities.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={addEntry}>
          Add volunteer role
        </Button>
      </div>

      {statusMessage ? (
        <p role="status" className="m-0 text-xs text-success">
          {statusMessage}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="m-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {error}
        </p>
      ) : null}

      {drafts.length === 0 ? (
        <p className="m-0 text-xs text-text-secondary">
          No volunteering entries yet. Click &ldquo;Add volunteer role&rdquo; to add one.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {drafts.map((entry, idx) => (
            <article
              key={entry.id}
              data-slot="volunteer-entry-card"
              className="flex flex-col gap-3 rounded-sm border border-border bg-surface-muted/40 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-xs font-medium text-text">
                  {entry.role.trim() || entry.organization.trim() || `Volunteer entry ${idx + 1}`}
                </h3>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={saving || idx === 0}
                    onClick={() => moveEntry(idx, -1)}
                  >
                    Move up
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={saving || idx === drafts.length - 1}
                    onClick={() => moveEntry(idx, 1)}
                  >
                    Move down
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => removeEntry(entry.id)}
                  >
                    Remove
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Organization">
                  {(controlProps) => (
                    <Input
                      value={entry.organization}
                      placeholder="e.g. Code for Good"
                      disabled={saving}
                      onChange={(e) => updateEntry(entry.id, { organization: e.target.value })}
                      {...controlProps}
                    />
                  )}
                </Field>
                <Field label="Volunteer role">
                  {(controlProps) => (
                    <Input
                      value={entry.role}
                      placeholder="e.g. Technical Mentor"
                      disabled={saving}
                      onChange={(e) => updateEntry(entry.id, { role: e.target.value })}
                      {...controlProps}
                    />
                  )}
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Start year">
                  {(controlProps) => (
                    <Input
                      type="number"
                      min={MIN_RESUME_YEAR}
                      max={MAX_RESUME_YEAR}
                      value={entry.start?.year ?? ''}
                      disabled={saving}
                      onChange={(e) =>
                        updateDate(
                          entry.id,
                          'start',
                          e.target.value,
                          String(entry.start?.month ?? ''),
                        )
                      }
                      {...controlProps}
                    />
                  )}
                </Field>
                <Field label="Start month">
                  {(controlProps) => (
                    <Input
                      type="number"
                      min={1}
                      max={12}
                      value={entry.start?.month ?? ''}
                      disabled={saving}
                      onChange={(e) =>
                        updateDate(
                          entry.id,
                          'start',
                          String(entry.start?.year ?? ''),
                          e.target.value,
                        )
                      }
                      {...controlProps}
                    />
                  )}
                </Field>
                <Field label="End year">
                  {(controlProps) => (
                    <Input
                      type="number"
                      min={MIN_RESUME_YEAR}
                      max={MAX_RESUME_YEAR}
                      value={entry.current ? '' : (entry.end?.year ?? '')}
                      disabled={saving || entry.current}
                      onChange={(e) =>
                        updateDate(entry.id, 'end', e.target.value, String(entry.end?.month ?? ''))
                      }
                      {...controlProps}
                    />
                  )}
                </Field>
                <Field label="End month">
                  {(controlProps) => (
                    <Input
                      type="number"
                      min={1}
                      max={12}
                      value={entry.current ? '' : (entry.end?.month ?? '')}
                      disabled={saving || entry.current}
                      onChange={(e) =>
                        updateDate(entry.id, 'end', String(entry.end?.year ?? ''), e.target.value)
                      }
                      {...controlProps}
                    />
                  )}
                </Field>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-text">
                <input
                  type="checkbox"
                  checked={entry.current}
                  disabled={saving}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    updateEntry(entry.id, checked ? { current: true } : { current: false });
                  }}
                />
                Ongoing volunteer role (Present)
              </label>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-text">Highlights</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => addBullet(entry.id)}
                  >
                    Add highlight
                  </Button>
                </div>
                {entry.bullets.map((bullet, bIdx) => (
                  <div key={bullet.id} className="flex items-center gap-2">
                    <Input
                      aria-label={`Volunteer highlight ${bIdx + 1}`}
                      value={bullet.text}
                      placeholder="Describe impact or leadership contribution..."
                      disabled={saving}
                      onChange={(e) => updateBullet(entry.id, bullet.id, e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      onClick={() => removeBullet(entry.id, bullet.id)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Button type="button" variant="primary" size="sm" disabled={saving} onClick={handleSave}>
          {saving ? 'Saving…' : 'Save volunteering'}
        </Button>
      </div>
    </section>
  );
}
