export default function ErrorState({ message }) {
  return (
    <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
      {message}
    </p>
  );
}
