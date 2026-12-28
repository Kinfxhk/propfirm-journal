import { useLayoutEffect, useRef } from 'react';

// Each opening mounts a fresh form. Close before unmounting so the browser
// restores keyboard focus to the button that launched the dialog.
export function useDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return ref;
}
