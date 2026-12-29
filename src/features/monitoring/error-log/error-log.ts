import {
  Response_Line,
  Response_Line_Axis_Error,
  Response_Line_Driver_Error,
} from "~/proto/mmc/info_pb";

/** Errors that a driver or an axis has right now. */
export type ActiveError = {
  /** e.g. "line1 · Driver 2" */
  location: string;
  /** Names of the error fields that are true, e.g. "overcurrent" */
  names: string[];
};

/**
 * One row of the log. It starts with the first error of a driver or an axis,
 * and ends when all errors of that driver or axis are gone.
 * Times are Unix time in milliseconds, taken when the GUI saw the change.
 */
export type ErrorLogEntry = {
  location: string;
  /** Every error seen between `occurredAt` and the end of the entry. */
  names: string[];
  occurredAt: number;
  /** The error was already there, so `occurredAt` is only the connection time. */
  occurredBeforeConnection?: boolean;
  clearedAt?: number;
  /** The connection was lost first, so it is unknown when the error cleared. */
  disconnected?: boolean;
};

export const MAX_ERROR_LOG_ENTRIES = 500;

export const isActive = (entry: ErrorLogEntry): boolean =>
  entry.clearedAt === undefined && !entry.disconnected;

export function findActiveErrors(
  lines: { id: number; name: string }[],
  systems: Pick<Response_Line, "id" | "driverErrors" | "axisErrors">[],
): ActiveError[] {
  return systems.flatMap((system) => {
    const line = lines.find(({ id }) => id === system.id);
    // A response can still arrive after the lines were removed.
    if (!line) return [];

    const toActiveError = (
      kind: string,
      error: Response_Line_Driver_Error | Response_Line_Axis_Error,
    ) => ({
      location: `${line.name} · ${kind} ${error.id}`,
      names: Object.entries(error)
        .filter(([, value]) => value === true)
        .map(([name]) => name),
    });
    return [
      ...system.driverErrors.map((error) => toActiveError("Driver", error)),
      ...system.axisErrors.map((error) => toActiveError("Axis", error)),
    ].filter(({ names }) => names.length > 0);
  });
}

/**
 * Compares the log with the errors of the latest poll. Returns the same array
 * when nothing changed, so that polling does not redraw the table.
 * Errors of the first poll after connecting are older than the connection, so
 * their time is unknown.
 */
export function updateErrorLog(
  log: ErrorLogEntry[],
  activeErrors: ActiveError[],
  now: number,
  isFirstPoll = false,
): ErrorLogEntry[] {
  const activeEntriesAt = (location: string) =>
    log.filter((entry) => isActive(entry) && entry.location === location);
  const findNewNames = ({ location, names }: ActiveError) => {
    const loggedNames = activeEntriesAt(location).flatMap(({ names }) => names);
    return names.filter((name) => !loggedNames.includes(name));
  };

  const updated = log.map((entry) => {
    if (!isActive(entry)) return entry;
    const error = activeErrors.find((e) => e.location === entry.location);
    if (!error) return { ...entry, clearedAt: now };
    // A new error has a known time, so it does not belong in this entry.
    if (entry.occurredBeforeConnection) return entry;
    const newNames = findNewNames(error);
    if (newNames.length === 0) return entry;
    return { ...entry, names: [...entry.names, ...newNames] };
  });

  const added = activeErrors
    .filter(({ location }) =>
      activeEntriesAt(location).every(
        (entry) => entry.occurredBeforeConnection,
      ),
    )
    .map(
      (error): ErrorLogEntry => ({
        location: error.location,
        names: findNewNames(error),
        occurredAt: now,
        ...(isFirstPoll && { occurredBeforeConnection: true }),
      }),
    )
    .filter(({ names }) => names.length > 0);

  const isChanged =
    added.length > 0 || updated.some((entry, i) => entry !== log[i]);
  return isChanged ? sortAndLimit([...added, ...updated]) : log;
}

/** Ends the active entries when the connection is lost. */
export function disconnectErrorLog(log: ErrorLogEntry[]): ErrorLogEntry[] {
  if (!log.some(isActive)) return log;
  return sortAndLimit(
    log.map((entry) =>
      isActive(entry) ? { ...entry, disconnected: true } : entry,
    ),
  );
}

/** Active entries first, then the newest. The oldest ended ones are dropped. */
function sortAndLimit(log: ErrorLogEntry[]): ErrorLogEntry[] {
  const byNewest = [...log].sort((a, b) => b.occurredAt - a.occurredAt);
  const active = byNewest.filter(isActive);
  const ended = byNewest.filter((entry) => !isActive(entry));
  const endedLimit = Math.max(0, MAX_ERROR_LOG_ENTRIES - active.length);
  return [...active, ...ended.slice(0, endedLimit)];
}
