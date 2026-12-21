import { TabContext } from "~/components/workspace/tab/tab-types";
import { tabStore } from "~/stores/layout/layout";

export function addNewTab(key: string, newTab: TabContext) {
  if (tabStore.has(key)) {
    const tabCtx = tabStore.get(key)!;
    tabCtx[1]("tabContext", tabCtx[0].tabContext.length, newTab);
    setTimeout(() => {
      tabCtx[1]("focusedTab", newTab.tab.id);
    });
  }
}

export function generateNewLogViewerTab(filePath: string) {
  const id = crypto.randomUUID();
  const newTab: TabContext = {
    tab: {
      id: id,
      tabName: filePath
        .replaceAll("\\", "/")
        .match(/[^?!//]+$/!)!
        .toString()
        .slice(0, -4) as string,
    },
    tabPage: {
      logViewerTabPage: {
        filePath: filePath.replaceAll("\\", "/"),
        plotSplitIndex: [],
        plotContext: [],
        plotXScale: [0, 0],
      },
    },
  };
  return newTab;
}
