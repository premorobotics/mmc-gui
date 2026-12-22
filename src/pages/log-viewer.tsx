import { Panel } from "~/components/workspace/panel/panel";
import { PanelLayout } from "~/components/workspace/panel/panel-layout";
import { TabList } from "~/components/workspace/tab/tab-list";
import { Pages } from "~/stores/pages";
import { LogViewerTabPageContent } from "~/features/log-viewer/log-viewer-tab-page-content";
import { toaster } from "~/components/ui/toast.tsx";
import { FileHandler } from "~/features/log-viewer/file-handler";
import { generateNewLogViewerTab } from "~/features/log-viewer/tab-factory";
import { addNewTab, createLayout } from "~/stores/layout/layout-dao";
import { createSignal, onMount } from "solid-js";
import { Show } from "solid-js";
import { toErrorMessage } from "~/utils/to-error-message";

function LogViewer() {
  const [render, setRender] = createSignal<boolean>(false);

  onMount(() => {
    createLayout(Pages.LogViewer);
    setRender(true);
  });

  const fileHandler = new FileHandler();
  async function createLogViewerTab(key: string) {
    try {
      const filePath = await fileHandler.openFileDialog("csv");
      const newTab = generateNewLogViewerTab(filePath);
      addNewTab(key, newTab);
    } catch (e) {
      const errorMessage = toErrorMessage(e);
      if (errorMessage) {
        toaster.create({
          title: "Log viewer tab failed",
          description: errorMessage.description,
          type: "error",
        });
      }
    }
  }

  return (
    <Show when={render()}>
      <div style={{ "overflow-y": "hidden", width: `100%`, height: "100%" }}>
        <PanelLayout id={Pages.LogViewer}>
          <Panel>
            <TabList
              onCreateTab={async (key) => {
                await createLogViewerTab(key);
              }}
            >
              <LogViewerTabPageContent />
            </TabList>
          </Panel>
        </PanelLayout>
      </div>
    </Show>
  );
}

export default LogViewer;
