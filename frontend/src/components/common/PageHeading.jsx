export default function PageHeading({ title, description }) {
  return (
    <div className="mb-7">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">
        Workspace
      </p>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
      {description && (
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>
      )}
    </div>
  );
}
