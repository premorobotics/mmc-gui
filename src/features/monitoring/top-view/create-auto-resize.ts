import { createSignal, onMount, onCleanup, createMemo } from "solid-js";
import { Response_Track_Line } from "~/proto/mmc/layout_pb";
import { Bounds, Size, bounds, fitView } from "./geometry";

export function createAutoResize(
  container: () => HTMLDivElement,
  layout: Response_Track_Line[],
  carrierLength: (lineId: number) => number,
) {
  const [size, setSize] = createSignal<Size>({ width: 0, height: 0 });

  onMount(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(container());
    onCleanup(() => observer.disconnect());
  });

  // Only grows, otherwise the whole drawing would move along with a shuttle.
  const box = createMemo<Bounds | null>(
    (prev) => bounds(prev, layout, carrierLength),
    null,
  );

  const fittedView = createMemo(() => {
    const current = box();
    const { width, height } = size();
    if (!current || width === 0 || height === 0) return null;
    return fitView(current, { width, height });
  });

  return { fittedView };
}
