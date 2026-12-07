import { context, reddit } from '@devvit/web/server';

/** The moderator menu and app-install trigger both call this function. */
export const createPost = async () => {
  if (!context.subredditName) throw new Error('No subreddit in Devvit context');
  return reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: '🚂 RELAYSHIFT — One daily puzzle, endless handoffs',
    entry: 'default',
  });
};
