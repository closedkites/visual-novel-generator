// Touch helpers for phones and tablets.

// A finger covers far more than a mouse pointer: points on the model are
// picked within a larger radius when the press comes from a touch screen.
export const pickRadius = (event, mouse) => (event?.pointerType === "touch" || event?.pointerType === "pen" ? Math.max(mouse, 28) : mouse);

export const coarsePointer = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

// Bigger transform arrows when the main pointer is a finger.
export const gizmoSize = (mouse) => (coarsePointer() ? Math.max(mouse, 1.05) : mouse);

/**
 * Press and hold on a touch screen opens what right-click opens. iOS Safari
 * fires no contextmenu event at all, and Android fires one that we may also
 * receive: the second within a second of ours is ignored. The click that
 * follows a long press is swallowed so it does not also run the tap action.
 */
export function longPress(root, selector, open, { delay = 520 } = {}) {
  let timer = null,
    start = null,
    firedAt = 0;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };
  root.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    const target = e.target.closest(selector);
    if (!target || !root.contains(target)) return;
    start = [e.clientX, e.clientY];
    cancel();
    timer = setTimeout(() => {
      timer = null;
      firedAt = Date.now();
      navigator.vibrate?.(12);
      open(target, e);
    }, delay);
  });
  root.addEventListener("pointermove", (e) => {
    if (timer && start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10) cancel();
  });
  for (const type of ["pointerup", "pointercancel", "dragstart"]) root.addEventListener(type, cancel);
  root.addEventListener(
    "click",
    (e) => {
      if (Date.now() - firedAt < 800) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  root.addEventListener(
    "contextmenu",
    (e) => {
      if (Date.now() - firedAt < 1000) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
}
