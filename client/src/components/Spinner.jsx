export default function Spinner({ size = 'sm', className = '' }) {
  const dimensions = size === 'lg' ? 'h-8 w-8 border-2' : 'h-4 w-4 border-2';
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block animate-spin rounded-full border-current border-t-transparent ${dimensions} ${className}`}
    />
  );
}
