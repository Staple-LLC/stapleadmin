import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookMarked, Plus, Search, TriangleAlert } from 'lucide-react';
import { api, type Handoff, type KnowledgeView } from '../lib/api';

const queryKey = ['purrse-knowledge'];
const stages: Record<Handoff['stage'], string> = {
  local: 'In development',
  tested: 'Tested locally',
  merged: 'Merged to main',
  testflight: 'TestFlight',
  released: 'Production',
};
const labels = { ...stages, reported: 'Owner update' };
const sources = {
  owner: 'WhatsApp correction',
  development: 'Owner handoff',
  github: 'GitHub main',
};
const referencePattern = /^(?:[a-zA-Z0-9][a-zA-Z0-9._-]{0,23}|[a-f0-9]{40})$/;
const empty: Handoff = {
  topic: '',
  summary: '',
  stage: 'local',
  reference: '',
};
const dates = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kuala_Lumpur',
  hourCycle: 'h23',
});
const pageSize = 8;

function valid(value: unknown): value is Handoff {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 4)
    return false;
  const { topic, summary, stage, reference } = value as Partial<Handoff>;
  return (
    typeof topic === 'string' &&
    topic.trim().length >= 2 &&
    topic.length <= 64 &&
    typeof summary === 'string' &&
    summary.trim().length >= 8 &&
    summary.length <= 240 &&
    typeof stage === 'string' &&
    Object.hasOwn(stages, stage) &&
    typeof reference === 'string' &&
    referencePattern.test(reference) &&
    !/[\u0000-\u001f\u007f]/.test(topic + summary + reference)
  );
}

function Editor({
  busy,
  cancel,
  save,
}: {
  busy: boolean;
  cancel: () => void;
  save: (draft: Handoff) => void;
}) {
  const [draft, setDraft] = useState(empty);
  const [reviewed, setReviewed] = useState(false);
  const [reading, setReading] = useState(false);
  const [issue, setIssue] = useState('');
  const disabled = busy || reading;
  function change(values: Partial<Handoff>) {
    setDraft({ ...draft, ...values });
    setReviewed(false);
    setIssue('');
  }

  function load(file: File) {
    const invalid =
      'Choose a handoff JSON file up to 4 KB with a topic, summary, stage and build reference.';
    setReviewed(false);
    if (file.size > 4096) {
      setIssue(invalid);
      return;
    }
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const input: unknown = JSON.parse(String(reader.result));
        if (!valid(input)) {
          setIssue(invalid);
          return;
        }
        change(input);
      } catch {
        setIssue(invalid);
      }
    };
    reader.onerror = () => setIssue(invalid);
    reader.onloadend = () => setReading(false);
    reader.readAsText(file);
  }
  return (
    <form
      aria-label="Product handoff"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && !issue && reviewed && valid(draft)) save(draft);
      }}
    >
      <label className="title-field">
        Fill in from a local file (optional)
        <input
          type="file"
          accept=".json,application/json"
          disabled={disabled}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) load(file);
          }}
        />
      </label>
      <p className="title-field">
        Review the details before saving. Files stay on this device. Only the
        fields below are shared with the team.
      </p>
      {issue && (
        <p className="title-field" role="alert">
          {issue}
        </p>
      )}
      <label>
        Feature
        <input
          required
          disabled={disabled}
          minLength={2}
          maxLength={64}
          placeholder="Receipt scanning"
          value={draft.topic}
          onChange={(e) => change({ topic: e.target.value })}
        />
      </label>
      <label>
        Reported stage
        <select
          disabled={disabled}
          value={draft.stage}
          onChange={(e) =>
            change({ stage: e.target.value as Handoff['stage'] })
          }
        >
          {Object.entries(stages).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Build or revision
        <input
          required
          disabled={disabled}
          maxLength={40}
          placeholder="ios-34 or revision ID"
          value={draft.reference}
          onChange={(e) => change({ reference: e.target.value })}
        />
      </label>
      <label className="title-field">
        What changed?
        <textarea
          disabled={disabled}
          required
          rows={3}
          minLength={8}
          maxLength={240}
          placeholder="The camera pauses after one capture."
          value={draft.summary}
          onChange={(e) => change({ summary: e.target.value })}
        />
      </label>
      {draft.reference && !referencePattern.test(draft.reference) && (
        <p className="title-field">
          Use a short build ID up to 24 characters or a full 40-character
          revision.
        </p>
      )}
      <label className="title-field team-option">
        <input
          required
          type="checkbox"
          disabled={disabled || !!issue || !valid(draft)}
          checked={reviewed}
          onChange={(e) => setReviewed(e.target.checked)}
        />
        <span>
          I reviewed the stage and removed private information. This note can be
          used by all agents until forgotten.
        </span>
      </label>
      <div className="actions title-field">
        <button
          type="submit"
          className="accent"
          disabled={disabled || !!issue || !reviewed || !valid(draft)}
        >
          {busy ? 'Saving…' : 'Save handoff'}
        </button>
        <button
          type="button"
          className="subtle"
          onClick={cancel}
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function TeamKnowledge() {
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(pageSize);
  const [notice, setNotice] = useState('');
  const { data, isError, refetch } = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.knowledge(signal),
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
  const update = useMutation({
    mutationFn: (action: Handoff | string) =>
      typeof action === 'string'
        ? api.forgetKnowledge(action)
        : api.addHandoff(action),
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    onSuccess: async (next: KnowledgeView, action) => {
      await client.cancelQueries({ queryKey });
      client.setQueriesData({ queryKey }, next);
      setAdding(false);
      setConfirm(null);
      if (typeof action === 'string') {
        setNotice('Product note forgotten.');
      } else {
        setSearch('');
        setFilter('all');
        setLimit(pageSize);
        setNotice('Handoff saved.');
      }
    },
    onError: () => {
      void refetch();
    },
  });
  const entries = data?.entries ?? [];
  const terms = search.trim().toLowerCase().split(/\s+/);
  const filtered = entries.filter((e) => {
    if (
      filter === 'conflicts'
        ? !e.conflict
        : filter !== 'all' && e.stage !== filter
    )
      return false;
    const text = [
      e.topic,
      e.summary,
      e.reference,
      labels[e.stage],
      sources[e.source],
    ]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const busy = update.isPending;
  function reset() {
    setConfirm(null);
    setNotice('');
    setLimit(pageSize);
    if (!busy) update.reset();
  }
  return (
    <section
      className="learning product-notes"
      aria-label="Shared product knowledge"
    >
      <div className="shift-head">
        <h2>
          <BookMarked size={20} aria-hidden />
          Shared product knowledge
        </h2>
        {data?.enabled && !adding && !isError && (
          <button
            type="button"
            className="accent"
            disabled={busy}
            onClick={() => {
              reset();
              setAdding(true);
            }}
          >
            <Plus size={16} aria-hidden />
            Add handoff
          </button>
        )}
      </div>
      {isError ? (
        <button type="button" className="subtle" onClick={() => refetch()}>
          Retry loading product notes
        </button>
      ) : !data ? (
        <p>Loading product notes…</p>
      ) : (
        <>
          <p>
            {data.enabled
              ? 'The team can use these notes for context. A correction, handoff or GitHub change alone cannot verify a release.'
              : 'Product learning is paused. Enable knowledge in Settings → Team controls and turn on Automatic learning to use these notes.'}
          </p>
          {adding && data.enabled && (
            <Editor
              busy={busy}
              cancel={() => {
                reset();
                setAdding(false);
              }}
              save={(draft) => update.mutate(draft)}
            />
          )}
          {update.isError && (
            <p role="alert">
              {adding
                ? 'Couldn’t save. Check the stage and remove sensitive information. The library may be full or this handoff was previously forgotten.'
                : 'Couldn’t forget this note. Refresh and try again.'}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {!entries.length ? (
            <p className="empty">No product notes yet.</p>
          ) : (
            <>
              <div className="filters">
                <label className="knowledge-search">
                  <Search size={16} aria-hidden />
                  <input
                    aria-label="Search product notes"
                    type="search"
                    placeholder="Search features or builds"
                    value={search}
                    onChange={(e) => {
                      reset();
                      setSearch(e.target.value);
                    }}
                  />
                </label>
                <select
                  aria-label="Filter product notes"
                  value={filter}
                  onChange={(e) => {
                    reset();
                    setFilter(e.target.value);
                  }}
                >
                  <option value="all">All notes ({entries.length})</option>
                  <option value="conflicts">
                    Conflicting notes (
                    {entries.filter((e) => e.conflict).length})
                  </option>
                  {Object.entries(labels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              {!filtered.length && (
                <p className="empty">
                  No matching notes. Try another feature or stage.
                </p>
              )}
              <ul>
                {filtered.slice(0, limit).map((e) => (
                  <li key={e.id}>
                    <div>
                      <div className="actions">
                        <strong>{e.topic}</strong>
                        <span className="knowledge-stage">
                          {labels[e.stage]}
                        </span>
                        {e.conflict && (
                          <span className="knowledge-conflict">
                            <TriangleAlert size={14} aria-hidden />
                            Conflicting reports · verify before use
                          </span>
                        )}
                      </div>
                      <p>{e.summary}</p>
                      <div className="knowledge-source">
                        <span>
                          {sources[e.source]}
                          {e.reference && ' · ' + e.reference}
                        </span>
                        <time dateTime={new Date(e.updatedAt).toISOString()}>
                          {dates.format(e.updatedAt)} MYT
                        </time>
                      </div>
                    </div>
                    {confirm === e.id ? (
                      <div className="actions learning-confirm">
                        <p>
                          Forget this note for all agents? The original chat or
                          development history stays intact. The identical note
                          cannot be saved again.
                        </p>
                        <button
                          type="button"
                          className="subtle"
                          disabled={busy}
                          onClick={() => setConfirm(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="accent"
                          disabled={busy}
                          onClick={() => update.mutate(e.id)}
                        >
                          Confirm forget
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="link"
                        disabled={busy || adding}
                        aria-label={
                          'Forget ' +
                          e.topic +
                          (e.reference ? ' ' + e.reference : '')
                        }
                        onClick={() => {
                          reset();
                          setConfirm(e.id);
                        }}
                      >
                        Forget
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {limit < filtered.length && (
                <button
                  type="button"
                  className="subtle"
                  onClick={() => setLimit((n) => n + pageSize)}
                >
                  Show more ({filtered.length - limit} remaining)
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
