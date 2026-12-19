export default function StatusBadge({ status, isActive }) {
  const label = isActive === false ? 'PAUSED' : status;
  return <span className={`badge badge-${label.toLowerCase()}`}>{label}</span>;
}
