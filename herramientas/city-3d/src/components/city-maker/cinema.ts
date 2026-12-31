import { useEffect, useRef, useState, type RefObject } from "react";

/** A tap brings the controls back. Dragging, pinching and zooming still belong to OrbitControls. */
export function useCinema(canvas: RefObject<HTMLCanvasElement | null>, available: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  const [enabled, setEnabled] = useState(false);
  const cinema = enabled && available;
  const enter = () => {
    document.querySelectorAll<HTMLElement>(".maker [popover]").forEach((el) => el.hidePopover?.());
    canvas.current?.focus({ preventScroll: true });
    setEnabled(true);
  };

  useEffect(() => {
    const view = canvas.current;
    if (!view) return;
    const exit = () => {
      setEnabled(false);
      requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
    };
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLInputElement) return;
      const shortcut = event.key.toLowerCase() === "c";
      if (cinema && (shortcut || event.key === "Escape" || event.key === "Tab")) {
        event.preventDefault();
        exit();
      } else if (shortcut && !button.current?.disabled && available) {
        button.current?.click();
      }
    };
    let tap: PointerEvent | undefined;
    const start = (e: PointerEvent) => { tap = e.isPrimary && e.button === 0 ? e : undefined; };
    const move = (e: PointerEvent) => {
      if (tap && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) > 7) tap = undefined;
    };
    const end = (e: PointerEvent) => {
      move(e);
      if (tap && e.pointerId === tap.pointerId && e.timeStamp - tap.timeStamp < 500) exit();
      tap = undefined;
    };
    const leave = () => setEnabled(false);
    window.addEventListener("keydown", key);
    window.addEventListener("popstate", leave);
    if (cinema) {
      view.addEventListener("pointerdown", start);
      view.addEventListener("pointermove", move);
      view.addEventListener("pointerup", end);
    }
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("popstate", leave);
      view.removeEventListener("pointerdown", start);
      view.removeEventListener("pointermove", move);
      view.removeEventListener("pointerup", end);
    };
  }, [canvas, cinema, available]);

  return { button, cinema, enter };
}
