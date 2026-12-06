export default function LoadingState({ label = 'Loading…' }) {
  return (
    <p className="text-sm text-slate-500" role="status">
      {label}
    </p>
  );
}
