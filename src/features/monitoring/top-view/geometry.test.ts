import { expect, test } from "vitest";
import { MAX_SCALE } from "./constants";
import { fitView, zoomAt, zoomView } from "./geometry";

const fit = fitView(
  { minX: 0, minY: 0, maxX: 10_000, maxY: 2_000 },
  { width: 1096, height: 596 },
);
const pointAt = (view: typeof fit, pointer: { x: number; y: number }) => ({
  x: view.x + pointer.x / view.scale,
  y: view.y + pointer.y / view.scale,
});

test("fits the whole drawing with padding", () => {
  expect(fit.scale).toBeCloseTo(0.1);
  expect(pointAt(fit, { x: 48, y: 298 }).x).toBeCloseTo(0);
  expect(pointAt(fit, { x: 48, y: 298 }).y).toBeCloseTo(1_000);
});

test("keeps the point under the pointer in place while zooming", () => {
  const pointer = { x: 700, y: 250 };
  const view = zoomView(fit, zoomAt(fit, pointer, 0.4));
  expect(view.scale).toBe(0.4);
  expect(pointAt(view, pointer).x).toBeCloseTo(pointAt(fit, pointer).x);
  expect(pointAt(view, pointer).y).toBeCloseTo(pointAt(fit, pointer).y);
});

test("does not leave the area of the fitted view", () => {
  const view = zoomView(fit, { scale: 0.2, centerX: -1e6, centerY: 1e6 });
  expect(view.x).toBeCloseTo(fit.x);
  expect(view.y + view.height).toBeCloseTo(fit.y + fit.height);
});

test("limits the scale", () => {
  const center = { centerX: 5_000, centerY: 1_000 };
  expect(zoomView(fit, { scale: 0.01, ...center }).scale).toBe(fit.scale);
  expect(zoomView(fit, { scale: 100, ...center }).scale).toBe(MAX_SCALE);
});
