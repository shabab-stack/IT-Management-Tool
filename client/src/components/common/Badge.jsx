const COLORS = {
  // employee status
  ACTIVE:      { bg:'#dcfce7', color:'#166534' },
  INACTIVE:    { bg:'#fef9c3', color:'#854d0e' },
  OFFBOARDED:  { bg:'#fee2e2', color:'#991b1b' },
  // asset status
  AVAILABLE:   { bg:'#dcfce7', color:'#166534' },
  ASSIGNED:    { bg:'#dbeafe', color:'#1e40af' },
  REPAIR:      { bg:'#fef9c3', color:'#854d0e' },
  RETIRED:     { bg:'#f3f4f6', color:'#6b7280' },
  // ticket status / priority
  OPEN:        { bg:'#dbeafe', color:'#1e40af' },
  IN_PROGRESS: { bg:'#fef9c3', color:'#854d0e' },
  PENDING:     { bg:'#ede9fe', color:'#5b21b6' },
  RESOLVED:    { bg:'#dcfce7', color:'#166534' },
  CLOSED:      { bg:'#f3f4f6', color:'#6b7280' },
  LOW:         { bg:'#f3f4f6', color:'#6b7280' },
  MEDIUM:      { bg:'#fef9c3', color:'#854d0e' },
  HIGH:        { bg:'#fee2e2', color:'#991b1b' },
  CRITICAL:    { bg:'#fecaca', color:'#7f1d1d' },
  // roles
  IT_ADMIN:    { bg:'#ede9fe', color:'#5b21b6' },
  IT_MANAGER:  { bg:'#dbeafe', color:'#1e40af' },
  AUDITOR:     { bg:'#fef9c3', color:'#854d0e' },
  READ_ONLY:   { bg:'#f3f4f6', color:'#6b7280' },
};

export default function Badge({ value }) {
  const c = COLORS[value] ?? { bg: '#f3f4f6', color: '#374151' };
  return (
    <span style={{ background: c.bg, color: c.color, borderRadius: 9999, padding: '2px 10px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
      {value?.replace(/_/g, ' ')}
    </span>
  );
}
