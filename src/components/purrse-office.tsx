import Growth from './growth';
import { useRef, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Page } from './office-dashboard';
import FeatureCentre, { useFeatures, featureStatus } from './feature-centre';
import TeamSources from './team-sources';
import TeamControls from './team-controls';
import TeamKnowledge from './team-knowledge';
import TeamScorecard from './team-scorecard';
import TeamMemory from './team-memory';
import TeamBoard from './team-board';
import TeamNotifications from './team-notifications';
import TeamPerformance from './team-performance';
import { taskLabel } from './team-labels';

export default function PurrseOffice() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [office, setOffice] = useState<Document | null>(null);
  const [page, setPage] = useState<Page>('overview');
  const { data, isError, refetch } = useQuery({
    queryKey: ['purrse-office'],
    queryFn: ({ signal }) => api.office(signal),
    refetchInterval: 2000,
    refetchOnWindowFocus: true,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const tester = useQuery({
    queryKey: ['purrse-qa'],
    enabled: !!data && !isError,
    queryFn: ({ signal }) => api.qaStatus(signal),
    refetchInterval: 10000,
    gcTime: 0,
    retry: false,
  });
  useEffect(() => {
    if (office)
      frame.current?.contentWindow?.postMessage(
        {
          type: 'qa-status',
          tester: isError || tester.isError ? null : tester.data?.tester,
        },
        location.origin,
      );
  }, [office, isError, tester.data, tester.isError]);
  useEffect(() => {
    if (!office || (!isError && !data)) return;
    // Keep evidence and controls in React. The room only needs a status label.
    const labels = new Map(
      data?.workforce?.jobs
        .filter((job) => job.investigation)
        .map((job) => ['job-' + job.id, taskLabel(job)]),
    );
    const feed =
      data && !isError
        ? {
            now: data.now,
            runs: data.runs.map((run) =>
              labels.has(run.id)
                ? { ...run, finding: labels.get(run.id) }
                : run,
            ),
            tasks: data.tasks,
            preferences: data.preferences,
          }
        : null;
    frame.current?.contentWindow?.postMessage(
      { type: 'office', feed },
      window.location.origin,
    );
  }, [office, data, isError]);
  useEffect(() => {
    const el = frame.current,
      body = office?.body;
    if (!body || !el) return;
    const observer = new ResizeObserver(() => {
      el.style.height = Math.ceil(body.getBoundingClientRect().height) + 'px';
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [office]);

  // Owner actions stay in React; messages to the animated room are read-only.
  const slot = office?.getElementById('workforce');
  const ready = !!(slot && data?.workforce && !isError);
  const features = useFeatures(ready, page === 'features');
  const waiting = isError || !data;
  useLayoutEffect(() => {
    const root = office?.getElementById('purrse-studio');
    if (!office || !root) return;
    if (waiting) {
      root.dataset.view = 'loading';
      return () => {
        delete root.dataset.view;
      };
    }
    if (!ready || !office.getElementById('hq-nav')) return;
    root.dataset.view = page;
    const element = frame.current;
    if (element && element.getBoundingClientRect().top < 0)
      element.scrollIntoView?.({ block: 'start' });
    if (page === 'overview') office.dispatchEvent(new Event('office-follow'));
    office.dispatchEvent(new Event('office-visibility'));
    return () => {
      delete root.dataset.view;
    };
  }, [office, ready, page, waiting]);
  useEffect(() => {
    if (!office || !ready) return;
    const activity = () => setPage('activity');
    office.addEventListener('office-activity', activity);
    return () => office.removeEventListener('office-activity', activity);
  }, [office, ready]);
  return (
    <>
      <iframe
        ref={frame}
        onLoad={() => setOffice(frame.current?.contentDocument ?? null)}
        title="Purrse HQ animated office and conversation history"
        src="/office/index.html"
        style={{
          display: 'block',
          border: 0,
          width: '100%',
          minHeight: 420,
          background: '#f7f8fa',
        }}
      />
      {slot &&
        waiting &&
        createPortal(
          <section role="status">
            {isError ? (
              <>
                The office lost its connection. Retrying…{' '}
                <button className="subtle" onClick={() => refetch()}>
                  Retry now
                </button>
              </>
            ) : (
              'Connecting to the team…'
            )}
          </section>,
          slot,
        )}
      {slot &&
        ready &&
        page === 'health' &&
        !data?.monitoring &&
        createPortal(
          <section role="status">Monitoring data is unavailable.</section>,
          slot,
        )}
      {slot &&
        ready &&
        page === 'qa' &&
        tester.isError &&
        createPortal(
          <section role="status">
            Couldn’t load the latest Mac test. Retrying…
          </section>,
          slot,
        )}
      {slot &&
        ready &&
        page === 'sources' &&
        !data?.sources?.length &&
        createPortal(
          <section role="status">No data sources have reported yet.</section>,
          slot,
        )}
      {slot &&
        data?.workforce &&
        !isError &&
        createPortal(
          <>
            {data.sources && data.sources.length > 0 && (
              <TeamSources
                sources={data.sources}
                now={data.now}
                refresh={refetch}
              />
            )}
            {page === 'controls' && <TeamControls />}
            {page === 'calls' && <TeamControls history />}
            {page === 'memory' && (
              <TeamKnowledge key={String(data.workforce.learning)} />
            )}
            {page === 'results' && <TeamScorecard />}
            {page === 'growth' && <Growth go={setPage} />}
            {page === 'features' && <FeatureCentre feed={features} />}
            <TeamBoard
              workspace={
                office
                  ? {
                      doc: office,
                      page,
                      go: setPage,
                      now: data.now,
                      featureStatus: featureStatus(features),
                      testerError: tester.isError,
                      tester: tester.isError ? undefined : tester.data?.tester,
                      activeRun: data.runs.find(
                        (run) => run.status === 'active',
                      )?.id,
                    }
                  : undefined
              }
              team={data.workforce}
              monitoring={data.monitoring}
              runs={data.runs}
              refresh={refetch}
              viewRun={(id) => {
                setPage('activity');
                frame.current?.contentWindow?.postMessage(
                  { type: 'office-run', id },
                  window.location.origin,
                );
              }}
            >
              <TeamNotifications
                scheduled={data.workforce.enabled && data.workforce.available}
              />
              <TeamMemory team={data.workforce} />
              <TeamPerformance
                team={data.workforce}
                monitoring={data.monitoring}
              />
            </TeamBoard>
          </>,
          slot,
        )}
    </>
  );
}
