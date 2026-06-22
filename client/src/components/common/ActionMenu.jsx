import { Dropdown, DropdownTrigger, DropdownPopover, DropdownMenu, DropdownItem } from '@heroui/react';

/**
 * Row actions menu. Same API as before:
 *   <ActionMenu items={[
 *     { label: 'Edit',   icon: 'ti-pencil', onClick: fn },
 *     { label: 'Delete', icon: 'ti-trash',  onClick: fn, danger: true },
 *     { divider: true },
 *     { label: 'View',   icon: 'ti-eye',    onClick: fn, disabled: cond },
 *   ]} />
 * Optional `trigger` renders custom trigger content (not a nested button).
 * Rendered with HeroUI v3's accessible Dropdown/Menu.
 */
export default function ActionMenu({ items, trigger }) {
  const visible = items.filter((it) => !it.divider);
  return (
    <Dropdown>
      <DropdownTrigger
        className={trigger ? 'inline-flex items-center bg-transparent border-0 p-0 cursor-pointer' : 'action-menu-btn'}
        aria-label="Actions"
      >
        {trigger ?? <i className="ti ti-dots" />}
      </DropdownTrigger>
      <DropdownPopover className="min-w-[180px]">
        <DropdownMenu>
          {visible.map((item, i) => (
            <DropdownItem
              key={i}
              isDisabled={item.disabled}
              className={item.danger ? 'text-[var(--danger)] data-[focused]:text-[var(--danger)]' : undefined}
              onAction={() => item.onClick?.()}
            >
              <span className="flex items-center gap-2">
                {item.icon && <i className={`ti ${item.icon}`} aria-hidden="true" />}
                {item.label}
              </span>
            </DropdownItem>
          ))}
        </DropdownMenu>
      </DropdownPopover>
    </Dropdown>
  );
}
