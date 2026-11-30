import type { Express } from 'express';
import { z } from 'zod';
import { log } from '../../core/logging/log';
import { optInSong, optOutSong } from './opt-outs';
import { runHghGapFinder, runHghReport } from './service';

const optOutBody = z.object({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/),
  title: z.string().trim().min(1).max(500),
});

export function registerHghGapRoutes(app: Express) {
  app.get('/api/hgh/status', async (_req, res) => {
    try {
      res.json(await runHghGapFinder());
    } catch (err: any) {
      log(`HGH status error: ${err.message}`, 'hgh-gap.routes');
      res.status(500).json({ message: err.message || 'HGH status failed' });
    }
  });

  // Opt a playlist song out of the gap report (PIN-protected in server/index.ts).
  app.post('/api/hgh/opt-outs', async (req, res) => {
    const parsed = optOutBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, message: 'videoId and title are required' });
      return;
    }
    try {
      await optOutSong(parsed.data.videoId, parsed.data.title);
      res.json({ ok: true });
    } catch (err) {
      log(`HGH opt-out failed: ${String(err)}`, 'hgh-gap.routes');
      res.status(500).json({ ok: false, message: 'Could not opt out song' });
    }
  });

  // Opt a song back in.
  app.delete('/api/hgh/opt-outs/:videoId', async (req, res) => {
    try {
      await optInSong(req.params.videoId);
      res.json({ ok: true });
    } catch (err) {
      log(`HGH opt-in failed: ${String(err)}`, 'hgh-gap.routes');
      res.status(500).json({ ok: false, message: 'Could not opt song back in' });
    }
  });

  app.post('/api/test/hgh-gap-tracker', async (_req, res) => {
    try {
      const result = await runHghReport('manual');
      res.json({ ok: true, message: 'His Glory Heralds gap report sent — check inbox', result });
    } catch (err) {
      log(`HGH gap tracker test failed: ${String(err)}`, 'hgh-gap.routes');
      res.status(500).json({ ok: false, message: String(err) });
    }
  });
}
