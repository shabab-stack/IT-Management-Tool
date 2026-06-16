import { createContext, useContext, useState, useCallback, useRef } from 'react';
import Modal from './Modal.jsx';

const ConfirmContext = createContext(null);

/**
 * App-wide confirmation dialog. Usage:
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title, message, confirmLabel, danger }))) return;
 */
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((opts = {}) => new Promise((resolve) => {
    resolver.current = resolve;
    setState({
      title:        opts.title        ?? 'Are you sure?',
      message:      opts.message      ?? '',
      confirmLabel: opts.confirmLabel ?? 'Confirm',
      danger:       opts.danger       ?? false,
    });
  }), []);

  const done = (result) => { resolver.current?.(result); resolver.current = null; setState(null); };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <Modal title={state.title} onClose={() => done(false)} icon={<i className="ti ti-alert-triangle" />}>
          <div className="modal-body">
            <p style={{ fontSize: 13, color: 'var(--text1)', lineHeight: 1.6, margin: 0 }}>{state.message}</p>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => done(false)} autoFocus>Cancel</button>
            <button className={`btn ${state.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => done(true)}>
              {state.confirmLabel}
            </button>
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
