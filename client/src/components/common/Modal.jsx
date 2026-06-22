import { Modal as HModal } from '@heroui/react';

/**
 * App modal. Same API as before — { title, onClose, children, icon } — but rendered
 * with HeroUI v3's accessible modal primitives. Always open while mounted; callers
 * unmount it to close. Children typically supply their own body/footer markup.
 */
export default function Modal({ title, onClose, children, icon }) {
  return (
    <HModal isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <HModal.Backdrop>
        <HModal.Container placement="center" className="w-full max-w-[580px]">
          <HModal.Dialog>
            <HModal.Header>
              {icon && <HModal.Icon>{icon}</HModal.Icon>}
              <HModal.Heading>{title}</HModal.Heading>
              <HModal.CloseTrigger />
            </HModal.Header>
            {children}
          </HModal.Dialog>
        </HModal.Container>
      </HModal.Backdrop>
    </HModal>
  );
}
