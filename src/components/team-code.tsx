import { useState } from 'react';
import { GitBranch, GitPullRequestDraft } from 'lucide-react';
import type { CodeRun, CodeTarget, Workforce, WorkAction } from '../lib/api';

const statuses: Record<CodeRun['status'], string> = {
  queued: 'Code change queued',
  preparing: 'Preparing the change',
  testing: 'Running GitHub checks',
  passed: 'Checks passed',
  requested: 'Draft PR queued',
  opening: 'Opening draft PR',
  draft: 'Draft PR opened',
  failed: 'Code work stopped',
  unconfirmed: 'Outcome unconfirmed',
  cancelled: 'Code change cancelled',
};

// Leave new, unknown states locked until HQ understands how to handle them.
export const codePending = (run?: CodeRun | null) =>
  !!run &&
  !['passed', 'failed', 'unconfirmed', 'cancelled', 'draft'].includes(
    run.status,
  );

function repository(repo: CodeTarget['repo']) {
  if (repo === 'mobile') return 'Staple-LLC/purrse';
  if (repo === 'backend') return 'Staple-LLC/purrse-backend';
  return null;
}

type Props = {
  id: string;
  team: Pick<Workforce, 'coding' | 'targets' | 'enabled' | 'available'>;
  busy: boolean;
  submit: (action: WorkAction) => void;
};

function disabledReason(team: Props['team']) {
  if (!team.coding)
    return 'Code changes need to be enabled with a dedicated GitHub key.';
  if (!team.available)
    return 'The team is offline. Code changes will be available when it reconnects.';
  if (!team.enabled)
    return 'Resume the team schedule to continue with code changes.';
}

const fileKey = ({ repo, path }: CodeTarget) => repo + ':' + path;

function CodeFile({ file, branch }: { file: CodeTarget; branch?: string }) {
  return (
    <div className="title-field code-file">
      <b>{repository(file.repo)}</b>
      <code>
        {file.path
          .split('/')
          .flatMap((part, i) => (i ? ['/', <wbr key={i} />, part] : [part]))}
      </code>
      {branch && <code>{branch}</code>}
    </div>
  );
}

export function CodeRequest({ id, team, busy, submit }: Props) {
  const [selection, setSelection] = useState('');
  const [acceptance, setAcceptance] = useState('');
  const [test, setTest] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const ready =
    confirmed &&
    acceptance.trim().length >= 8 &&
    test.trim().length >= 8 &&
    acceptance.trim().toLowerCase() !== test.trim().toLowerCase();
  const reset = () => {
    setConfirmed(false);
    setTest('');
    setAcceptance('');
  };
  if (team.coding === undefined) return null;
  const files =
    team.targets?.filter(({ repo, path }) => repository(repo) && path) ?? [];
  const disabled =
    disabledReason(team) ||
    (!files.length && 'No files are enabled for code changes.');
  if (disabled) return <p className="code-disabled">{disabled}</p>;
  // Look up the exact choice again on every refresh. Never substitute another file.
  const file = files.find((target) => fileKey(target) === selection);
  return (
    <details className="code-request">
      <summary>Prepare a code change</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!file || busy || !ready) return;
          reset();
          setSelection('');
          submit({
            action: file.repo === 'mobile' ? 'code-mobile' : 'code-backend',
            id,
            title: file.path,
            plan: {
              acceptance: acceptance.trim(),
              test: test.trim(),
              confirmed: true,
            },
          });
        }}
      >
        <label className="title-field">
          File to change
          <select
            required
            value={file ? selection : ''}
            onChange={(e) => {
              reset();
              setSelection(e.target.value);
            }}
          >
            <option value="">Choose one file…</option>
            {files.map((target) => (
              <option key={fileKey(target)} value={fileKey(target)}>
                {target.repo === 'mobile' ? 'Mobile' : 'Backend'} ·{' '}
                {target.path.split('/').pop()}
              </option>
            ))}
          </select>
        </label>
        {file && (
          <>
            <CodeFile file={file} />
            <p className="title-field">
              Review scope, risks and steps above. Request a revision if
              anything is unclear. Use synthetic examples and leave out personal
              details.
            </p>
            <label className="title-field">
              Expected result
              <input
                value={acceptance}
                required
                minLength={8}
                maxLength={180}
                onChange={(e) => {
                  setAcceptance(e.target.value);
                  setConfirmed(false);
                }}
                placeholder="A blank amount stays empty instead of showing zero"
              />
            </label>
            <label className="title-field">
              Regression test
              <input
                value={test}
                required
                minLength={8}
                maxLength={180}
                onChange={(e) => {
                  setTest(e.target.value);
                  setConfirmed(false);
                }}
                placeholder="Clear the amount and check the placeholder"
              />
            </label>
            <p className="title-field">
              Share this file, plan, task and report with OpenAI? Allow up to
              $0.08 from the AI budget for the proposal, independent reviews and
              up to three repairs. After review passes, Engineering will create
              a separate branch <code>purrse-hq/code-{id}</code> on GitHub and
              run automated checks there.
            </p>
            <p className="title-field">
              You decide whether to open a draft PR after checks pass. The team
              won’t change main, merge or deploy.
            </p>
            <label className="title-field team-option">
              <input
                type="checkbox"
                required
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              I’ve reviewed the plan and resolved the open questions.
            </label>
            <div className="title-field actions">
              <button
                type="submit"
                className="accent"
                disabled={busy || !ready}
              >
                <GitBranch size={16} aria-hidden />
                Confirm & run checks
              </button>
            </div>
          </>
        )}
      </form>
    </details>
  );
}

const validSha = (value: string | null) =>
  typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value);
const validId = (value: string | null) =>
  typeof value === 'string' && /^[1-9][0-9]*$/.test(value);

export function CodeProgress({
  id,
  team,
  code,
  review,
  busy,
  submit,
}: Props & { code: CodeRun; review: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const { baseSha, commitSha, runId, prNumber, status } = code;
  const repo = repository(code.repo);
  const hasDiff =
    repo && validSha(baseSha) && validSha(commitSha) && baseSha !== commitSha;
  const disabled = disabledReason(team);
  const links = [
    hasDiff && {
      name: 'View diff',
      path: '/compare/' + baseSha + '...' + commitSha,
    },
    validId(runId) && { name: 'View checks', path: '/actions/runs/' + runId },
    validId(prNumber) && {
      name: 'Draft PR #' + prNumber,
      path: '/pull/' + prNumber,
    },
  ];
  return (
    <section className="code-run" aria-label={'Code change for task #' + id}>
      <b className="code-status" data-status={status} role="status">
        <GitBranch size={16} aria-hidden />
        {statuses[status] ?? 'Checking progress'}
      </b>
      <CodeFile file={code} branch={'purrse-hq/code-' + id} />
      {repo && links.some(Boolean) && (
        <div className="actions">
          {links.map(
            (link) =>
              link && (
                <a
                  key={link.path}
                  className="link"
                  href={'https://github.com/' + repo + link.path}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {link.name}
                </a>
              ),
          )}
        </div>
      )}
      {code.reason && <p className="reason">{code.reason}</p>}
      {status === 'unconfirmed' && (
        <p>Check GitHub before taking further action.</p>
      )}
      {review && (status === 'queued' || status === 'requested') && (
        <button
          type="button"
          className="subtle"
          disabled={busy}
          onClick={() => submit({ action: 'code-cancel', id })}
        >
          {status === 'requested'
            ? 'Cancel queued draft'
            : 'Cancel queued change'}
        </button>
      )}
      {review &&
        status === 'passed' &&
        (disabled || !hasDiff || !validId(runId) ? (
          <p>
            {disabled ||
              'Waiting for the exact diff and checks before opening a draft PR.'}
          </p>
        ) : !confirm ? (
          <button
            className="accent"
            type="button"
            disabled={busy}
            onClick={() => setConfirm(true)}
          >
            <GitPullRequestDraft size={16} aria-hidden />
            Open draft PR
          </button>
        ) : (
          <>
            <p>
              Open a draft pull request in <b>{repo}</b> from{' '}
              <code>purrse-hq/code-{id}</code> into <code>main</code>? HQ will
              close this task once the draft opens. You still control the merge
              and deployment.
            </p>
            <div className="actions">
              <button
                type="button"
                className="subtle"
                onClick={() => setConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="accent"
                disabled={busy}
                onClick={() => {
                  setConfirm(false);
                  submit({ action: 'code-draft', id });
                }}
              >
                Confirm draft PR
              </button>
            </div>
          </>
        ))}
    </section>
  );
}
