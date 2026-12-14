import { Accessor, createSignal, Setter } from "solid-js";
import { IpAddress } from "~/features/Monitoring/MonitoringSidebar/IpHistory";

export const [apiVersion, setApiVersion] = createSignal<string>("");

export type MonitoringInputs = Map<string, [Accessor<string>, Setter<string>]>;
export const monitoringInputs: MonitoringInputs = new Map();

export const [detectedServer, setDetectedServer] = createSignal<IpAddress[]>(
  [],
);

export const [ipHistory, setIpHistory] = createSignal<IpAddress[]>([]);
