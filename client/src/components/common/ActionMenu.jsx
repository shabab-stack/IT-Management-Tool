import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * Usage:
 *   <ActionMenu items={[
 *     { label: 'Edit',   icon: 'ti-pencil',  onClick: () => openEdit(row) },
 *     { label: 'Delete', icon: 'ti-trash',   onClick: () => openDelete(row), danger: true },
 *     { divider: true },
 *     { label: 'View',   icon: 'ti-eye',     onClick: () => openView(row),   disabled: someCondition },
 *   ]} />
 */
export default function ActionMenu({ items, trigger }) {
  const [open, setOpen]   = useState(false);
  const [pos, setPos]     = useState({ top: 0, left: 0 });
  const btnRef            = useRef(null);
  const menuRef           = useRef(null);

  function toggle(e) {
    e.stopPropagation();
    if (open) { setOpen(false); return; }
    const rect = btnRef.current.getBoundingClientRect();
    // Default: open below-right; flip left if near right edge
    const menuW = 180;
    const left  = rect.right - menuW > 8 ? rect.right - menuW : rect.left;
    setPos({ top: rect.bottom + 4, left });
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    function handle(e) {
      if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) {
        setOpen(false);
      }
    }
    function onScroll() { setOpen(false); }
    document.addEventListener('mousedown', handle);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', handle);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  return (
    <>
      {trigger
        ? <button ref={btnRef} onClick={toggle} title="Change"
            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
            {trigger}
          </button>
        : <button ref={btnRef} className="action-menu-btn" onClick={toggle} title="Actions">
            <i className="ti ti-dots" />
          </button>}

      {open && createPortal(
        <div
          ref={menuRef}
          className="action-menu-dropdown"
          style={{ top: pos.top, left: pos.left }}
          onClick={e => e.stopPropagation()}
        >
          {items.map((item, i) =>
            item.divider
              ? <div key={i} className="action-menu-divider" />
              : (
                <button
                  key={i}
                  className={`action-menu-item${item.danger ? ' danger' : ''}`}
                  disabled={item.disabled}
                  onClick={() => { setOpen(false); item.onClick?.(); }}
                >
                  {item.icon && <i className={`ti ${item.icon}`} />}
                  {item.label}
                </button>
              )
          )}
        </div>,
        document.body
      )}
    </>
  );
}
