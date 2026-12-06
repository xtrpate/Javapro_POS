import { Link } from 'react-router-dom';
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-20 text-center">
      <p className="text-sm font-semibold text-blue-700">404</p>
      <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500">
        The address may be incorrect or the page may have moved.
      </p>
      <Link
        className="mt-6 inline-block rounded-lg bg-[#10243a] px-4 py-2 text-sm text-white"
        to="/dashboard"
      >
        Return to dashboard
      </Link>
    </div>
  );
}
