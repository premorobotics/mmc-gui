import { For, Show } from "solid-js";
import * as Table from "~/components/ui/table.tsx";
import { Text } from "~/components/ui/text.tsx";
import { ErrorLogEntry, isActive } from "./error-log.ts";

export type ErrorLogTableProps = {
  errorLog: ErrorLogEntry[];
};

export const ErrorLogTable = (props: ErrorLogTableProps) => {
  return (
    <Show
      when={props.errorLog.length > 0}
      fallback={
        <Text color="fg.subtle" textStyle="sm" padding="0.5rem 1rem">
          No errors recorded.
        </Text>
      }
    >
      <Table.Root borderBottomWidth="1px" marginBottom="1em">
        <Table.Head>
          <Table.Row>
            <Table.Header fontWeight="bold">Occurred</Table.Header>
            <Table.Header fontWeight="bold">Cleared</Table.Header>
            <Table.Header fontWeight="bold">Location</Table.Header>
            <Table.Header fontWeight="bold">Error</Table.Header>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          <For each={props.errorLog}>
            {(entry) => (
              <Table.Row>
                <Table.Cell>
                  {entry.occurredBeforeConnection
                    ? "Error occurred before connecting to server"
                    : formatDateTime(entry.occurredAt)}
                </Table.Cell>
                <Table.Cell>
                  <ClearedText entry={entry} />
                </Table.Cell>
                <Table.Cell>{entry.location}</Table.Cell>
                <Table.Cell>
                  <Text color={isActive(entry) ? "red.9" : "fg.muted"}>
                    {entry.names.join(", ")}
                  </Text>
                </Table.Cell>
              </Table.Row>
            )}
          </For>
        </Table.Body>
      </Table.Root>
    </Show>
  );
};

const ClearedText = (props: { entry: ErrorLogEntry }) => (
  <Show
    when={props.entry.clearedAt}
    fallback={
      <Show
        when={props.entry.disconnected}
        fallback={
          <Text color="red.9" fontWeight="bold">
            Active
          </Text>
        }
      >
        <Text color="fg.muted">Disconnected</Text>
      </Show>
    }
  >
    {(time) => formatDateTime(time())}
  </Show>
);

/** Local date and time, e.g. "2026-12-29 14:32:10" */
function formatDateTime(time: number): string {
  const date = new Date(time);
  const pad = (n: number) => n.toString().padStart(2, "0");
  const ymd = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  const hms = [date.getHours(), date.getMinutes(), date.getSeconds()];
  return `${ymd.map(pad).join("-")} ${hms.map(pad).join(":")}`;
}
