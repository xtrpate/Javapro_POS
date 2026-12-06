import { useEffect, useState } from 'react';
import { CircleCheck, CircleX, LoaderCircle } from 'lucide-react';
import api from '../../services/api.js';

export default function ApiStatus() {
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    api
      .get('/health')
      .then(() => active && setStatus('online'))
      .catch(() => active && setStatus('offline'));
    return () => {
      active = false;
    };
  }, []);

  const labels = { loading: 'Checking API', online: 'API reachable', offline: 'API unavailable' };
  const Icon = status === 'loading' ? LoaderCircle : status === 'online' ? CircleCheck : CircleX;
  const color =
    status === 'online'
      ? 'text-emerald-700'
      : status === 'offline'
        ? 'text-red-700'
        : 'text-slate-500';
  return (
    <div className={`flex items-center gap-2 text-xs ${color}`} aria-live="polite">
      <Icon size={15} />
      {labels[status]}
    </div>
  );
}
