import { Accessor, createSignal, Setter } from "solid-js";
import { IpAddress } from "~/features/monitoring/monitoring-sidebar/ip-history";
import { ErrorLogEntry } from "~/features/monitoring/error-log/error-log";

export const [apiVersion, setApiVersion] = createSignal<string>("");

export type MonitoringInputs = Map<string, [Accessor<string>, Setter<string>]>;
export const monitoringInputs: MonitoringInputs = new Map();

export const [detectedServer, setDetectedServer] = createSignal<IpAddress[]>(
  [],
);

export const [ipHistory, setIpHistory] = createSignal<IpAddress[]>([]);

// Global so that the log is kept while another page is open.
export const [errorLog, setErrorLog] = createSignal<ErrorLogEntry[]>([]);
/** Address of the server that the error log belongs to. */
export const [errorLogServer, setErrorLogServer] = createSignal<string>("");
