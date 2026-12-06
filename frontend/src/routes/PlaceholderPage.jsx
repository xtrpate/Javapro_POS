import { Construction } from 'lucide-react';
import PageHeading from '../components/common/PageHeading.jsx';

export default function PlaceholderPage({ title, description }) {
  return (
    <>
      <PageHeading title={title} description={description} />
      <section className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-4 inline-flex rounded-lg bg-amber-50 p-3 text-amber-700">
          <Construction size={22} />
        </div>
        <h2 className="font-semibold text-slate-900">Planned for a later phase</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
          This screen is a navigation placeholder. Business workflows and data will be designed and
          implemented in a later development phase.
        </p>
      </section>
    </>
  );
}
