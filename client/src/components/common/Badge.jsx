import { Chip } from '@heroui/react';

// Map each domain status/role value to a HeroUI Chip color.
// HeroUI v3 chip colors: accent (brand purple) | success | warning | danger | default.
const COLOR = {
  // employee status
  ACTIVE:               'success',
  INACTIVE:             'warning',
  OFFBOARDED:           'danger',
  OFFBOARDING:          'warning',
  // asset
  AVAILABLE:            'success',
  ASSIGNED:             'accent',
  REPAIR:               'warning',
  IN_REPAIR:            'warning',
  RETIRED:              'default',
  // tickets
  OPEN:                 'accent',
  REOPENED:             'warning',
  IN_PROGRESS:          'warning',
  PENDING:              'warning',
  RESOLVED:             'success',
  CLOSED:               'default',
  // priority
  LOW:                  'default',
  MEDIUM:               'warning',
  HIGH:                 'accent',
  CRITICAL:             'danger',
  // roles
  IT_ADMIN:             'danger',
  IT_MANAGER:           'accent',
  AUDITOR:              'accent',
  READ_ONLY:            'default',
  // m365 groups
  GROUP:                'accent',
  SHARED_MAILBOX:       'accent',
  // decisions
  APPROVED:             'success',
  FLAGGED:              'danger',
  // lifecycle
  ONBOARDING_STARTED:   'accent',
  ONBOARDING_COMPLETE:  'success',
  OFFBOARDING_STARTED:  'warning',
  OFFBOARDING_COMPLETE: 'danger',
};

export default function Badge({ value }) {
  const color = COLOR[value] ?? 'default';
  return (
    <Chip color={color} variant="soft" size="sm">
      {value?.replace(/_/g, ' ')}
    </Chip>
  );
}
