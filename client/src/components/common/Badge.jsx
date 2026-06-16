const MAP = {
  // employee status
  ACTIVE:               'badge-green',
  INACTIVE:             'badge-amber',
  OFFBOARDED:           'badge-red',
  OFFBOARDING:          'badge-amber',
  // asset
  AVAILABLE:            'badge-green',
  ASSIGNED:             'badge-blue',
  REPAIR:               'badge-amber',
  IN_REPAIR:            'badge-amber',
  RETIRED:              'badge-gray',
  // tickets
  OPEN:                 'badge-blue',
  REOPENED:             'badge-amber',
  IN_PROGRESS:          'badge-amber',
  PENDING:              'badge-amber',
  RESOLVED:             'badge-green',
  CLOSED:               'badge-gray',
  // priority
  LOW:                  'badge-gray',
  MEDIUM:               'badge-amber',
  HIGH:                 'badge-purple',
  CRITICAL:             'badge-red',
  // roles
  IT_ADMIN:             'badge-red',
  IT_MANAGER:           'badge-purple',
  AUDITOR:              'badge-blue',
  READ_ONLY:            'badge-gray',
  // m365 groups
  GROUP:                'badge-blue',
  SHARED_MAILBOX:       'badge-purple',
  // decisions
  APPROVED:             'badge-green',
  FLAGGED:              'badge-red',
  // lifecycle
  ONBOARDING_STARTED:   'badge-blue',
  ONBOARDING_COMPLETE:  'badge-green',
  OFFBOARDING_STARTED:  'badge-amber',
  OFFBOARDING_COMPLETE: 'badge-red',
};

export default function Badge({ value }) {
  const cls = MAP[value] ?? 'badge-gray';
  return (
    <span className={`badge ${cls}`}>
      {value?.replace(/_/g, ' ')}
    </span>
  );
}
