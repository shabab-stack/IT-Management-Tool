import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ConfirmProvider, useConfirm } from '../ConfirmProvider.jsx';

// Tiny consumer that calls confirm() and reports the resolved value.
function Harness({ onResult }) {
  const confirm = useConfirm();
  return (
    <button onClick={async () => onResult(await confirm({ title: 'Sure?', message: 'Do it?', confirmLabel: 'Yes' }))}>
      trigger
    </button>
  );
}

describe('ConfirmProvider / useConfirm', () => {
  it('shows the dialog and resolves true when confirmed', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<ConfirmProvider><Harness onResult={onResult} /></ConfirmProvider>);

    await user.click(screen.getByText('trigger'));
    expect(screen.getByText('Do it?')).toBeInTheDocument();   // dialog visible

    await user.click(screen.getByText('Yes'));
    expect(onResult).toHaveBeenCalledWith(true);
    expect(screen.queryByText('Do it?')).not.toBeInTheDocument(); // dialog closed
  });

  it('resolves false when cancelled', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<ConfirmProvider><Harness onResult={onResult} /></ConfirmProvider>);

    await user.click(screen.getByText('trigger'));
    await user.click(screen.getByText('Cancel'));
    expect(onResult).toHaveBeenCalledWith(false);
  });
});
