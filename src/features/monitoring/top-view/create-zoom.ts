import { Accessor, createMemo, createSignal } from "solid-js";
import { MAX_SCALE, WHEEL_ZOOM_SPEED } from "./constants";
import { View, Zoom, zoomAt, zoomView } from "./geometry";

/** Zooms with the wheel and moves the zoomed drawing by dragging it. */
export function createZoom(fittedView: Accessor<View | null>) {
  // null fits the whole drawing, also after the area or the drawing resizes.
  const [zoom, setZoom] = createSignal<Zoom | null>(null);
  const [isDragging, setIsDragging] = createSignal<boolean>(false);

  const view = createMemo(() => {
    const fit = fittedView();
    const current = zoom();
    return fit && current ? zoomView(fit, current) : fit;
  });
  const isZoomed = () => zoom() !== null;

  const onWheel = (e: WheelEvent & { currentTarget: Element }) => {
    e.preventDefault();
    const fit = fittedView();
    const current = view();
    if (!fit || !current) return;

    const scale = Math.min(
      current.scale * Math.exp(-e.deltaY * WHEEL_ZOOM_SPEED),
      Math.max(MAX_SCALE, fit.scale),
    );
    if (scale <= fit.scale) {
      setZoom(null);
      return;
    }
    const { left, top } = e.currentTarget.getBoundingClientRect();
    const pointer = { x: e.clientX - left, y: e.clientY - top };
    setZoom(zoomAt(current, pointer, scale));
  };

  let lastPointer = { x: 0, y: 0 };

  const onPointerDown = (e: PointerEvent & { currentTarget: Element }) => {
    if (e.button !== 0 || !isZoomed()) return;
    // Keeps the drag going when the pointer leaves the drawing.
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPointer = { x: e.clientX, y: e.clientY };
    setIsDragging(true);
  };

  const onPointerMove = (e: PointerEvent) => {
    const current = view();
    if (!isDragging() || !isZoomed() || !current) return;
    const { scale, x, y, width, height } = current;
    setZoom({
      scale,
      centerX: x + width / 2 - (e.clientX - lastPointer.x) / scale,
      centerY: y + height / 2 - (e.clientY - lastPointer.y) / scale,
    });
    lastPointer = { x: e.clientX, y: e.clientY };
  };

  const cursor = () => {
    if (!isZoomed()) return "default";
    return isDragging() ? "grabbing" : "grab";
  };

  return {
    view,
    cursor,
    handlers: {
      onWheel,
      onPointerDown,
      onPointerMove,
      // Also fires after a normal release of the pointer.
      onLostPointerCapture: () => setIsDragging(false),
    },
  };
}
