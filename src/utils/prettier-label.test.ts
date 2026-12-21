import { expect, test } from "vitest";
import { prettierLabel } from "./prettier-label";

test("Test prettier label", () => {
  expect(prettierLabel("line_example")).toBe("Line Example");
});
