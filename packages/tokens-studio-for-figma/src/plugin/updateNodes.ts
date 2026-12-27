import setValuesOnNode from './setValuesOnNode';
import { postToUI } from './notifiers';
import { MessageFromPluginTypes } from '@/types/messages';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import { defaultWorker } from './Worker';
import { ProgressTracker } from './ProgressTracker';
import { destructureTokenForAlias, mapValuesToTokens } from './node';
import { NodeManagerNode } from './NodeManager';
import { defaultTokenValueRetriever } from './TokenValueRetriever';

export async function updateNodes(
  nodes: readonly NodeManagerNode[],
  baseFontSize: string,
) {
  // Big O (n * m): (n = amount of nodes, m = amount of applied tokens to the node)

  postToUI({
    type: MessageFromPluginTypes.START_JOB,
    job: {
      name: BackgroundJobs.PLUGIN_UPDATENODES,
      timePerTask: 2,
      completedTasks: 0,
      totalTasks: nodes.length,
    },
  });

  const tracker = new ProgressTracker(BackgroundJobs.PLUGIN_UPDATENODES);

  const tokens = defaultTokenValueRetriever.getTokens();

  try {
    for (let start = 0; start < nodes.length; start += 100) {
      await Promise.all(nodes.slice(start, start + 100).map(({ node, tokens: appliedTokens }) => defaultWorker.schedule(async () => {
        try {
          const rawTokenMap = destructureTokenForAlias(tokens, appliedTokens);
          const tokenValues = mapValuesToTokens(tokens, appliedTokens);
          await setValuesOnNode(
            {
              node,
              values: tokenValues,
              data: rawTokenMap,
              baseFontSize,
            },
          );
        } catch (e) {
          console.log('got error', e);
        } finally {
          tracker.next();
          tracker.reportIfNecessary();
        }
      })));
    }
  } finally {
    postToUI({
      type: MessageFromPluginTypes.COMPLETE_JOB,
      name: BackgroundJobs.PLUGIN_UPDATENODES,
    });
  }
}
