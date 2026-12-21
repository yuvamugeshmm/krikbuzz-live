export default function Alert({ message, type = 'error' }) {
  if (!message) return null;

  const styles =
    type === 'success'
      ? 'border-pitch-500/40 bg-pitch-500/10 text-pitch-400'
      : 'border-rose-500/40 bg-rose-500/10 text-rose-200';

  return (
    <div
      role="alert"
      className={`rounded-lg border px-4 py-3 text-sm leading-relaxed ${styles}`}
    >
      {message}
    </div>
  );
}
