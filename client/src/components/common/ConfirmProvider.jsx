import { createContext, useContext, useState, useCallback, useRef } from 'react';
import { Button } from '@heroui/react';
import Modal from './Modal.jsx';

const ConfirmContext = createContext(null);

/**
 * App-wide dialog. Two modes:
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title, message, confirmLabel, danger }))) return;   // confirm
 *   await confirm({ alert: true, title, message });                          // notice (OK only)
 */
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((opts = {}) => new Promise((resolve) => {
    resolver.current = resolve;
    const alert = opts.alert ?? false;
    setState({
      title:        opts.title        ?? (alert ? 'Heads up' : 'Are you sure?'),
      message:      opts.message      ?? '',
      confirmLabel: opts.confirmLabel ?? (alert ? 'Got it' : 'Confirm'),
      danger:       opts.danger       ?? false,
      alert,
      icon:         opts.icon         ?? 'ti-alert-triangle',
    });
  }), []);

  const done = (result) => { resolver.current?.(result); resolver.current = null; setState(null); };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <Modal title={state.title} onClose={() => done(false)} icon={<i className={`ti ${state.icon}`} />}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6, margin: 0 }}>{state.message}</p>
          </div>
          <div className="modal-footer">
            {!state.alert && <Button variant="outline" onPress={() => done(false)} autoFocus>Cancel</Button>}
            <Button variant={state.danger ? 'danger' : 'primary'} onPress={() => done(true)} autoFocus={state.alert}>
              {state.confirmLabel}
            </Button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within ConfirmProvider');
  return ctx;
}
