import { DurableObject } from 'cloudflare:workers';
import { watch, reserve } from './watch.mjs';

// Un seul créneau mémorisé, même après un redémarrage du Worker.
export class WatchSlots extends DurableObject {
  claim(hour) {
    return reserve(this.ctx.storage, hour);
  }
}

export default {
  async scheduled(event, env) {
    event.noRetry();
    const result = await watch(event.scheduledTime, {
      token: env.YOUTUBE_ACTIONS_TOKEN,
      claim: hour => env.SLOTS.getByName('youtube-main').claim(hour),
    });
    console.log(JSON.stringify({ slot: event.scheduledTime, result }));
  },
};
