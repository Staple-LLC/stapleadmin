import { useQuery } from '@tanstack/react-query';
import { NotebookTabs } from 'lucide-react';
import { api, type Workforce } from '../lib/api';
import { desks, time } from './team-labels';

export default function TeamMemory({
  team,
}: {
  team: Pick<Workforce, 'learning' | 'lessons' | 'jobs'>;
}) {
  const { data, isError, refetch } = useQuery({
    queryKey: [
      'purrse-memory',
      team.learning,
      team.lessons?.map((item) => item.id),
      team.jobs.map((job) => [job.id, job.updatedAt, job.code?.status]),
    ],
    enabled: team.learning === true,
    queryFn: ({ signal }) => api.projectMemory(signal),
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
  });
  return (
    <section className="learning" aria-label="Project memory">
      <h2>
        <NotebookTabs size={20} aria-hidden />
        Project memory
      </h2>
      {!team.learning || data?.enabled === false ? (
        <p>Handoffs are paused while learning is off.</p>
      ) : isError ? (
        <button className="subtle" onClick={() => refetch()}>
          Retry loading handoffs
        </button>
      ) : !data ? (
        <p>Loading handoffs…</p>
      ) : (
        <details>
          <summary>
            Current handoffs, milestones and decisions ({data.entries.length})
          </summary>
          {!data.entries.length && <p>No eligible history yet.</p>}
          <ul>
            {data.entries.map((item) => (
              <li key={item.kind + item.taskId} data-desk={item.desk}>
                <div>
                  <strong>
                    {desks[item.desk]} #{item.taskId} · {item.kind}
                  </strong>
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                </div>
                <time dateTime={new Date(item.updatedAt).toISOString()}>
                  {time.format(item.updatedAt)} MYT
                </time>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
