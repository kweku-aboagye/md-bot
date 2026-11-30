import { eq } from 'drizzle-orm';
import { db } from '../../core/db';
import { hghSongOptOuts } from '../../core/db/schema';
import { log } from '../../core/logging/log';

// Returns the opted-out video IDs. Never throws: if the database is unavailable
// the gap report still runs, it just shows every song.
export async function listOptedOutVideoIds(): Promise<Set<string>> {
  try {
    const rows = await db.select({ videoId: hghSongOptOuts.videoId }).from(hghSongOptOuts);
    return new Set(rows.map(row => row.videoId));
  } catch (err) {
    log(`Could not load HGH opt-outs, showing all songs: ${String(err)}`, 'hgh-gap');
    return new Set();
  }
}

export async function optOutSong(videoId: string, title: string): Promise<void> {
  await db
    .insert(hghSongOptOuts)
    .values({ videoId, title, optedOutAt: new Date() })
    .onConflictDoUpdate({ target: hghSongOptOuts.videoId, set: { title } });
}

export async function optInSong(videoId: string): Promise<void> {
  await db.delete(hghSongOptOuts).where(eq(hghSongOptOuts.videoId, videoId));
}
