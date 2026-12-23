import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FileHandler } from "./file-handler";

// The Tauri plugins only work inside the app, so replace them with mocks.
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

const fileHandler = new FileHandler();

const readCsv = (content: string) => {
  vi.mocked(readTextFile).mockResolvedValue(content);
  return fileHandler.readCsvFile("log.csv");
};

/** Message shown to the user, whether it rejects with an Error or a string. */
const readCsvError = async (content: string) => {
  try {
    await readCsv(content);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  throw new Error("Expected the file to be rejected.");
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("readCsvFile", () => {
  it.each([
    ["LF with trailing commas", "a,b,\n1,2,\n3,4,\n"],
    ["LF without trailing commas", "a,b\n1,2\n3,4\n"],
    ["CRLF with trailing commas", "a,b,\r\n1,2,\r\n3,4,\r\n"],
    ["CRLF without trailing commas", "a,b\r\n1,2\r\n3,4\r\n"],
  ])("reads each column as a series: %s", async (_, content) => {
    const csvFile = await readCsv(content);

    expect(csvFile.header).toEqual(["a", "b"]);
    expect(csvFile.series).toEqual([
      [1, 3],
      [2, 4],
    ]);
    expect(csvFile.enumSeriesMap).toBeUndefined();
  });

  it("reads enum values as numbers and keeps their names", async () => {
    const csvFile = await readCsv(
      "time,state,\n1,Run(1),\n2,Run(1),\n3,Stop(2),\n",
    );

    expect(csvFile.series).toEqual([
      [1, 2, 3],
      [1, 1, 2],
    ]);
    expect(csvFile.enumSeriesMap).toEqual(
      new Map([
        [
          "state",
          new Map([
            [1, "Run"],
            [2, "Stop"],
          ]),
        ],
      ]),
    );
  });

  it.each([
    ["empty file", "", "File is empty"],
    ["header only", "a,b,\n", "Missing data."],
    [
      "row cut in the middle",
      "a,b,\n1,2,\n3",
      "Header and data length mismatch.",
    ],
    [
      "text in the first row",
      "a,b,\n1,hello,\n2,world,\n",
      'Invalid value "hello" in column "b"',
    ],
    [
      "text after a valid enum",
      "a,b,\n1,Run(1),\n2,Sto,\n",
      'Invalid value "Sto" in column "b"',
    ],
  ])("rejects %s", async (_, content, message) => {
    expect(await readCsvError(content)).toBe(message);
  });

  // Without the column count check, udsv runs out of memory on blank headers.
  it.each([
    ["blank header at the start", ",a,b\n1,2\n"],
    ["blank header in the middle", "a,,b\n1,2\n"],
    ["blank header at the end", "a,b,,\n1,2,\n"],
    ["blank cell in a row", "a,b\n1,,2\n"],
  ])("rejects %s", async (_, content) => {
    expect(await readCsvError(content)).toBe(
      "Header and data length mismatch.",
    );
  });

  it("rejects the whole file when a single value is NaN", async () => {
    expect(await readCsvError("a,b,\n1,2,\n3,NaN,\n")).toMatch(
      /^Invalid CSV data at series,1,1: /,
    );
  });
});

describe("writeCsvFile", () => {
  it("writes a file that reads back as the same data", async () => {
    const csvFile = {
      header: ["time", "state"],
      series: [
        [1, 2],
        [1, 2],
      ],
      enumSeriesMap: new Map([
        [
          "state",
          new Map([
            [1, "Run"],
            [2, "Stop"],
          ]),
        ],
      ]),
    };

    await fileHandler.writeCsvFile("log.csv", csvFile);
    const [path, content] = vi.mocked(writeTextFile).mock.calls[0];

    expect(path).toBe("log.csv");
    expect(await readCsv(content)).toEqual(csvFile);
  });
});
