import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ProjectEntry } from '../../modules/core';
import { Button, Field, Input, AutoGrowTextarea } from '../ui';
import { reorderEntries } from './entryOrderModel';
import {
  addProjectBullet,
  addProjectEntry,
  addProjectLink,
  addProjectTechnology,
  getSafeProjectHref,
  MAX_PROJECT_BULLETS,
  MAX_PROJECT_ENTRIES,
  MAX_PROJECT_LINKS,
  MAX_PROJECT_TECHNOLOGIES,
  removeProjectEntryById,
  validateProjectsSection,
} from './projectsEditorModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';
import { useRemovalUndo } from './useRemovalUndo';
import { firstErrorMessage, useUnsavedInput, hasTypedChanges } from './unsavedInput';

export interface ProjectsEditorProps {
  initialEntries: readonly ProjectEntry[];
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  onSaveProjects: (projects: ProjectEntry[]) => void | Promise<void>;
  onDraftChange?: (projects: ProjectEntry[]) => void;
}

export function ProjectsEditor({
  initialEntries,
  saving,
  statusMessage,
  errorMessage,
  onSaveProjects,
  onDraftChange,
}: ProjectsEditorProps) {
  const [entries, setEntries] = useState<ProjectEntry[]>(() =>
    initialEntries.map((entry) => ({
      ...entry,
      links: entry.links.map((l) => ({ ...l })),
      technologies: entry.technologies.map((t) => ({ ...t })),
      bullets: entry.bullets.map((b) => ({ ...b })),
    })),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const removal = useRemovalUndo<ProjectEntry[]>(setEntries);
  const [initialSnapshot] = useState(() => entries);
  const liveResult = hasTypedChanges(entries, initialSnapshot)
    ? validateProjectsSection(entries)
    : null;
  useUnsavedInput(liveResult && !liveResult.ok ? firstErrorMessage(liveResult) : null);

  const mountedRef = useRef(false);
  const lastDraftRef = useRef<string>(JSON.stringify(initialEntries));

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (!onDraftChange) {
      return;
    }
    const result = validateProjectsSection(entries);
    if (!result.ok) {
      return;
    }
    const serialized = JSON.stringify(result.projects);
    if (serialized === lastDraftRef.current) {
      return;
    }
    lastDraftRef.current = serialized;
    onDraftChange(result.projects);
  }, [entries, onDraftChange]);

  function updateEntry(projectId: string, updater: (entry: ProjectEntry) => ProjectEntry) {
    setEntries((prev) => prev.map((entry) => (entry.id === projectId ? updater(entry) : entry)));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateProjectsSection(entries);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    setEntries(result.projects);
    void onSaveProjects(result.projects);
  }

  const displayedError = validationError ?? errorMessage;

  return (
    <section
      aria-labelledby="projects-editor-heading"
      className="rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="projects-editor-heading" className="mt-0 mb-1 text-lg font-semibold text-text">
            Projects
          </h2>
          <p className="m-0 text-sm text-text-muted">
            Add repeatable projects with technologies, bullets, and safe https/http links.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={saving || entries.length >= MAX_PROJECT_ENTRIES}
          onClick={() => {
            setEntries((prev) => addProjectEntry(prev));
            setValidationError(null);
          }}
        >
          Add project
        </Button>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <UndoRemovalNotice
          notice={removal.notice}
          onUndo={removal.undo}
          onDismiss={removal.dismiss}
          disabled={saving}
        />
        {entries.length === 0 ? (
          <div
            data-slot="projects-empty-state"
            className="rounded-sm border border-dashed border-border bg-surface-muted p-6 text-center"
          >
            <p className="mt-0 mb-1 text-sm font-medium text-text">No projects added yet.</p>
            <p className="m-0 text-xs text-text-muted">
              Select &ldquo;Add project&rdquo; to document open-source or portfolio work.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {entries.map((entry, index) => (
              <article
                key={entry.id}
                data-slot="project-card"
                data-entry-id={entry.id}
                className="flex flex-col gap-3 rounded-md border border-border bg-surface-muted p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="m-0 text-sm font-semibold text-text">
                    {entry.title.trim() || `Project ${index + 1}`}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving || index === 0}
                      aria-label={`Move up: project ${index + 1}`}
                      onClick={() => setEntries((prev) => reorderEntries(prev, index, index - 1))}
                    >
                      Move up
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving || index === entries.length - 1}
                      aria-label={`Move down: project ${index + 1}`}
                      onClick={() => setEntries((prev) => reorderEntries(prev, index, index + 1))}
                    >
                      Move down
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      aria-label={`Remove project ${index + 1}`}
                      onClick={() =>
                        removal.remove(`project ${index + 1}`, entries, () =>
                          setEntries((prev) => removeProjectEntryById(prev, entry.id)),
                        )
                      }
                    >
                      Remove project
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Project title">
                    {(controlProps) => (
                      <Input
                        value={entry.title}
                        disabled={saving}
                        placeholder="e.g. ResumeForge"
                        onChange={(event) =>
                          updateEntry(entry.id, (cur) => ({ ...cur, title: event.target.value }))
                        }
                        {...controlProps}
                      />
                    )}
                  </Field>

                  <Field label="Short description">
                    {(controlProps) => (
                      <AutoGrowTextarea
                        value={entry.description ?? ''}
                        disabled={saving}
                        placeholder="Local-first LaTeX resume builder"
                        onChange={(event) =>
                          updateEntry(entry.id, (cur) => ({
                            ...cur,
                            description: event.target.value,
                          }))
                        }
                        {...controlProps}
                      />
                    )}
                  </Field>
                </div>

                <div className="flex flex-col gap-2 rounded-sm border border-border bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text">Project links</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving || entry.links.length >= MAX_PROJECT_LINKS}
                      onClick={() => setEntries((prev) => addProjectLink(prev, entry.id))}
                    >
                      Add link
                    </Button>
                  </div>
                  {entry.links.map((link, linkIndex) => {
                    const safeHref = getSafeProjectHref(link.url);
                    return (
                      <div
                        key={link.id}
                        data-link-id={link.id}
                        className="flex flex-col gap-2 rounded-sm border border-border bg-surface-muted p-2"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <Field label={`Link ${linkIndex + 1} label`}>
                            {(controlProps) => (
                              <Input
                                value={link.label}
                                disabled={saving}
                                placeholder="Repository"
                                onChange={(event) =>
                                  updateEntry(entry.id, (cur) => ({
                                    ...cur,
                                    links: cur.links.map((l) =>
                                      l.id === link.id ? { ...l, label: event.target.value } : l,
                                    ),
                                  }))
                                }
                                {...controlProps}
                              />
                            )}
                          </Field>
                          <Field label={`Link ${linkIndex + 1} URL`}>
                            {(controlProps) => (
                              <Input
                                type="url"
                                value={link.url}
                                disabled={saving}
                                placeholder="https://example.invalid/repo"
                                onChange={(event) =>
                                  updateEntry(entry.id, (cur) => ({
                                    ...cur,
                                    links: cur.links.map((l) =>
                                      l.id === link.id ? { ...l, url: event.target.value } : l,
                                    ),
                                  }))
                                }
                                {...controlProps}
                              />
                            )}
                          </Field>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          {safeHref ? (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-link-state="active"
                              className="font-medium text-accent underline"
                            >
                              Preview link ({safeHref})
                            </a>
                          ) : (
                            <span data-link-state="inactive" className="text-text-muted">
                              Link inactive until URL uses https:// or http://
                            </span>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={saving}
                            onClick={() =>
                              removal.remove('project link', entries, () =>
                                updateEntry(entry.id, (cur) => ({
                                  ...cur,
                                  links: cur.links.filter((l) => l.id !== link.id),
                                })),
                              )
                            }
                          >
                            Remove link
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2 rounded-sm border border-border bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text">Technologies</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving || entry.technologies.length >= MAX_PROJECT_TECHNOLOGIES}
                      onClick={() => setEntries((prev) => addProjectTechnology(prev, entry.id))}
                    >
                      Add technology
                    </Button>
                  </div>
                  {entry.technologies.map((tech, techIndex) => (
                    <div key={tech.id} data-tech-id={tech.id} className="flex flex-col gap-2">
                      <div className="min-w-0 flex-1">
                        <Field label={`Technology ${techIndex + 1}`}>
                          {(controlProps) => (
                            <Input
                              value={tech.text}
                              disabled={saving}
                              placeholder="TypeScript"
                              onChange={(event) =>
                                updateEntry(entry.id, (cur) => ({
                                  ...cur,
                                  technologies: cur.technologies.map((t) =>
                                    t.id === tech.id ? { ...t, text: event.target.value } : t,
                                  ),
                                }))
                              }
                              {...controlProps}
                            />
                          )}
                        </Field>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving}
                        onClick={() =>
                          removal.remove('technology', entries, () =>
                            updateEntry(entry.id, (cur) => ({
                              ...cur,
                              technologies: cur.technologies.filter((t) => t.id !== tech.id),
                            })),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-2 rounded-sm border border-border bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text">Project bullets</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving || entry.bullets.length >= MAX_PROJECT_BULLETS}
                      onClick={() => setEntries((prev) => addProjectBullet(prev, entry.id))}
                    >
                      Add bullet
                    </Button>
                  </div>
                  {entry.bullets.map((bullet, bulletIndex) => (
                    <div key={bullet.id} data-bullet-id={bullet.id} className="flex flex-col gap-2">
                      <div className="min-w-0 flex-1">
                        <Field label={`Bullet ${bulletIndex + 1}`}>
                          {(controlProps) => (
                            <AutoGrowTextarea
                              value={bullet.text}
                              disabled={saving}
                              placeholder="Implemented WebAssembly compilation pipeline"
                              onChange={(event) =>
                                updateEntry(entry.id, (cur) => ({
                                  ...cur,
                                  bullets: cur.bullets.map((b) =>
                                    b.id === bullet.id ? { ...b, text: event.target.value } : b,
                                  ),
                                }))
                              }
                              {...controlProps}
                            />
                          )}
                        </Field>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving}
                        onClick={() =>
                          removal.remove('project bullet', entries, () =>
                            updateEntry(entry.id, (cur) => ({
                              ...cur,
                              bullets: cur.bullets.filter((b) => b.id !== bullet.id),
                            })),
                          )
                        }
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

        {displayedError ? (
          <p
            role="alert"
            className="m-0 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
          >
            {displayedError}
          </p>
        ) : null}

        {statusMessage ? (
          <p role="status" className="m-0 text-xs font-medium text-success">
            {statusMessage}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save projects'}
          </Button>
        </div>
      </form>
    </section>
  );
}
