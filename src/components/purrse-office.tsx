import { useRef, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export default function PurrseOffice() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const { data, isError } = useQuery({
    queryKey: ['purrse-office'],
    queryFn: ({ signal }) => api.office(signal),
    refetchInterval: 2000,
    refetchOnWindowFocus: true,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  useEffect(() => {
    if (!ready || (!isError && !data)) return;
    frame.current?.contentWindow?.postMessage(
      { type: 'office', feed: isError ? null : data },
      window.location.origin,
    );
  }, [ready, data, isError]);
  useEffect(() => {
    const el = frame.current,
      body = el?.contentDocument?.body;
    if (!ready || !body || !el) return;
    const observer = new ResizeObserver(() => {
      el.style.height = Math.ceil(body.getBoundingClientRect().height) + 'px';
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [ready]);
  return (
    <iframe
      ref={frame}
      onLoad={() => setReady(true)}
      title="Purrse HQ animated office and conversation history"
      src="/office/index.html"
      style={{
        display: 'block',
        border: 0,
        width: '100%',
        minHeight: 420,
        background: '#130f1e',
      }}
    />
  );
}
