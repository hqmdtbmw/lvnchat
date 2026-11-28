import { useEffect, useRef, type ComponentPropsWithRef, type ReactNode } from "react";

type WorkspaceDialogProps = Omit<ComponentPropsWithRef<"dialog">, "onCancel" | "onClick"> & {
  locked?: boolean;
  onDismiss?: () => void;
};

export function WorkspaceDialog({
  className,
  locked = false,
  onDismiss,
  ...props
}: WorkspaceDialogProps) {
  return (
    <dialog
      {...props}
      className={className ? `workspace-dialog ${className}` : "workspace-dialog"}
      onCancel={(event) => {
        if (locked || onDismiss) event.preventDefault();
        if (!locked) onDismiss?.();
      }}
      onClick={(event) => {
        if (locked || event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const outside = event.clientX < bounds.left || event.clientX > bounds.right
          || event.clientY < bounds.top || event.clientY > bounds.bottom;
        if (!outside) return;
        if (onDismiss) onDismiss();
        else event.currentTarget.close();
      }}
    />
  );
}

export function Modal({
  children,
  onClose,
  label,
  locked = false,
  className,
}: {
  children: ReactNode;
  onClose: () => void;
  label: string;
  locked?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <WorkspaceDialog
      ref={ref}
      className={className}
      aria-label={label}
      locked={locked}
      onDismiss={onClose}
    >
      {children}
    </WorkspaceDialog>
  );
}
