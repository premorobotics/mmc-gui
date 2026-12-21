import {
  Response_Line_Axis_Error,
  Response_Line_Driver_Error,
} from "~/proto/mmc/info_pb";
import { ErrorTable } from "./error-table";
import { Text } from "~/components/ui/text";
import { Show } from "solid-js";

export type StatusPageProps = {
  systemErrors: {
    lineName: string;
    axisErrors: Response_Line_Axis_Error[];
    driverErrors: Response_Line_Driver_Error[];
  }[];
};

export const StatusPage = (props: StatusPageProps) => {
  return (
    <>
      <Text fontWeight="bold" textStyle="lg" marginBottom="0.5em">
        Errors
      </Text>
      <Show
        when={props.systemErrors.length > 0}
        fallback={
          <Text color="fg.subtle" textStyle="sm">
            Connect to a server to see driver and axis errors.
          </Text>
        }
      >
        <ErrorTable systemErrors={props.systemErrors} />
      </Show>
    </>
  );
};
