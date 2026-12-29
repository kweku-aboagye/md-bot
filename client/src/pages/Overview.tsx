import { useState, useEffect, useCallback, type CSSProperties } from 'react';
import { T, LINKS, formatServiceDate, formatServiceDateShort } from '../theme';
import {
  Card, SectionHeader, Badge, StatusDot,
  SheetLink, RunButton, LoadingState, ErrorState,
} from '../components/ui';
import { useAuth } from '../auth-context';

// ── Types ─────────────────────────────────────────────────────────────────────
interface PwSection {
  name: string;
  leaderEmail: string | null;
  songs: Array<{ title: string; youtubeUrl?: string | null }>;
}
// The server returns one entry per service in the target Sunday's week, each
// carrying its own date (a week can hold a Friday half-night plus the Sunday).
interface PwService { serviceDate: string; sections: PwSection[] }
interface PwStatus  { targetSunday: string; services: PwService[] }

interface CelestialServiceStatus { date: string; event?: string | null; hymnSelected: boolean; songLink?: string | null; title?: string | null }
interface CelestialStatus { targetSunday: string; services: CelestialServiceStatus[]; hymnSelected: boolean }

interface HghServiceStatus { date: string; songSelected: boolean; title?: string | null }
interface HghSelectionStatus { targetSunday: string; services: HghServiceStatus[]; songSelected: boolean }

interface GapSong { videoId: string; title: string; url?: string | null }
interface HghStatus {
  totalPlaylistSongs: number;
  ministeredTitles: string[];
  unministeredSongs: GapSong[];
  optedOutSongs?: GapSong[];
  suggestedNext: GapSong | null;
}

// Fix: server returns `youtubeUrl`, not `url`
interface ZamarSong { title: string; youtubeUrl?: string | null; group: string; section?: string | null; serviceDate?: string | null }
interface ZamarStatus { songs: ZamarSong[]; emailSent: boolean; targetSunday: string }

// ── useFetch ──────────────────────────────────────────────────────────────────
// Auto-retries up to 8 times with exponential backoff when the server isn't
// ready yet (ECONNREFUSED / network error on startup race).
function useFetch<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (attempt = 0) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message ?? `Server error ${res.status}`);
      }
      setData(await res.json());
      setLoading(false);
    } catch (e: unknown) {
      const isNetworkErr = e instanceof TypeError; // fetch() network failure = server not up yet
      if (isNetworkErr && attempt < 8) {
        const delay = Math.min(500 * 2 ** attempt, 8000);
        setTimeout(() => load(attempt + 1), delay);
      } else {
        setError(e instanceof Error ? e.message : 'Unknown error');
        setLoading(false);
      }
    }
  }, [url]);

  useEffect(() => { load(); }, [load]);

  return { data, loading, error, reload: load };
}

// ── Derive per-section status ─────────────────────────────────────────────────
function sectionStatus(sec: PwSection): 'complete' | 'missing_links' | 'missing_leader' | 'missing_songs' {
  if (!sec.leaderEmail) return 'missing_leader';
  if (sec.songs.length === 0) return 'missing_songs';
  if (sec.songs.some(s => !s.youtubeUrl)) return 'missing_links';
  return 'complete';
}

// ── Panel 1: P&W ─────────────────────────────────────────────────────────────
function PWPanel({ targetSunday }: { targetSunday: string }) {
  const { data, loading, error, reload } = useFetch<PwStatus>('/api/pw/status');

  const statusMap = {
    complete:       { color: T.green,  bg: T.greenDim,  label: "Complete" },
    missing_links:  { color: T.amber,  bg: T.amberDim,  label: "Missing Links" },
    missing_leader: { color: T.red,    bg: T.redDim,    label: "No Leader" },
    missing_songs:  { color: T.red,    bg: T.redDim,    label: "No Songs" },
  };

  const services = data?.services ?? [];
  const sections = services.flatMap(svc => svc.sections);
  const complete = sections.filter(s => sectionStatus(s) === 'complete').length;
  const remindersSatisfied = sections.length > 0 && complete === sections.length;
  const multiService = services.length > 1;
  const subtitle = loading
    ? 'Loading…'
    : data
      ? sections.length > 0
        ? multiService
          ? `${services.length} services this week`
          : `Worship set for ${formatServiceDate(services[0].serviceDate)}`
        : 'No service data found'
      : 'Loading…';

  const renderSection = (svc: PwService, sec: PwSection) => {
    const st = sectionStatus(sec);
    const s = statusMap[st];
    const missingLinks = sec.songs.filter(song => !song.youtubeUrl).map(song => song.title);
    return (
      <div key={`${svc.serviceDate}-${sec.name}`} className="status-card">
        <div className="status-card__row">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="status-card__title">{sec.name}</div>
            <div className="status-card__meta">
              {sec.leaderEmail
                ? <><StatusDot ok={true} />{sec.leaderEmail}</>
                : <><StatusDot ok={false} /><span style={{ color: T.red }}>No leader</span></>}
            </div>
          </div>
          <Badge color={s.color} bg={s.bg} label={s.label} />
        </div>
        {missingLinks.length > 0 && (
          <div className="status-card__note" style={{ color: T.amber }}>
            Missing links: {missingLinks.join(", ")}
          </div>
        )}
      </div>
    );
  };

  return (
    <Card>
      <SectionHeader
        accent={T.indigo} icon="🎵" title="Shekinah Praise"
        subtitle={subtitle}
      />
      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && sections.length === 0 && (
        <div style={{ fontSize: 13, color: T.muted, fontStyle: "italic" }}>
          No service data found for {formatServiceDate(targetSunday)}
        </div>
      )}
      {data && sections.length > 0 && (
        multiService ? (
          <div className="stack-16">
            {services.map(svc => (
              <div key={svc.serviceDate}>
                <DateLabel date={svc.serviceDate} accent={T.indigo} />
                <div className="status-list">
                  {svc.sections.map(sec => renderSection(svc, sec))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="status-list">
            {services[0].sections.map(sec => renderSection(services[0], sec))}
          </div>
        )
      )}
      <div className="action-row">
        <SheetLink href={LINKS.pw} label="Open Shekinah Praise Doc" />
        <RunButton route="/api/test/pw-reminder" label="Send Reminder" onDone={reload} disabled={remindersSatisfied} />
      </div>
    </Card>
  );
}

// ── Shared: compact dated sub-header (e.g. "FRI, AUG 1 · Half Night") ──────────
function DateLabel({ date, accent, note }: { date: string; accent: string; note?: string | null }) {
  return (
    <div className="subsection-label" style={{ color: accent }}>
      {formatServiceDateShort(date)}{note ? ` · ${note}` : ''}
    </div>
  );
}

// ── Shared: selection panel body (Celestial / Heralds) ────────────────────────
// One service = the familiar single highlight card. More than one = a dated
// block per service (only the dates this group actually has), listing the
// picked song under each, so a mid-week service a group isn't part of never
// shows up here.
type SelectionService = { date: string; selected: boolean; title?: string | null; note?: string | null };

function SelectionBody({ services, accent, selectedText, missingText }: {
  services: SelectionService[];
  accent: string;
  selectedText: string;   // e.g. "Hymn selected"
  missingText: string;    // e.g. "No hymn selected"
}) {
  // Every service renders the same card: a "…selected ✓" / "No … selected"
  // status line with the picked song underneath. A dated sub-header is added on
  // top only when the week has more than one service, so single-service weeks
  // look exactly as before and Celestial and Heralds stay identical.
  const multi = services.length > 1;

  return (
    <>
      {services.map(svc => (
        <div
          key={svc.date}
          className="status-card status-card--highlight"
          style={{ '--status-color': svc.selected ? T.green : T.amber } as CSSProperties}
        >
          {multi && <DateLabel date={svc.date} accent={accent} note={svc.note} />}
          <div className="status-card__title" style={{ color: svc.selected ? T.green : T.amber }}>
            <StatusDot ok={svc.selected} />
            {svc.selected ? `${selectedText} ✓` : missingText}
          </div>
          {svc.selected && svc.title && <div className="status-card__meta">{svc.title}</div>}
        </div>
      ))}
    </>
  );
}

// ── Panel 2: Celestial ────────────────────────────────────────────────────────
function CelestialPanel({ targetSunday }: { targetSunday: string }) {
  const { data, loading, error, reload } = useFetch<CelestialStatus>('/api/celestial/status');
  const services = data?.services ?? [];
  const multi = services.length > 1;
  const subtitle = loading
    ? 'Loading…'
    : data
      ? multi
        ? `${services.length} services this week`
        : data.hymnSelected
          ? `Hymn selected for ${formatServiceDate(services[0]?.date ?? targetSunday)}`
          : `No hymn selected for ${formatServiceDate(services[0]?.date ?? targetSunday)}`
      : 'Loading…';

  return (
    <Card>
      <SectionHeader accent={T.purple} icon="🎼" title="Celestial Choir" subtitle={subtitle} />
      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && services.length > 0 && (
        <SelectionBody
          services={services.map(s => ({ date: s.date, selected: s.hymnSelected, title: s.title ?? null, note: s.event ?? null }))}
          accent={T.purple}
          selectedText="Hymn selected"
          missingText="No hymn selected"
        />
      )}
      {data && services.length === 0 && (
        <div style={{ fontSize: 13, color: T.muted, fontStyle: "italic", marginBottom: 12 }}>
          No service data found for {formatServiceDate(targetSunday)}
        </div>
      )}
      <div className="action-row">
        <SheetLink href={LINKS.celestial} label="Open Celestial Sheet" />
        <RunButton route="/api/test/celestial-reminder" label="Send Reminder" onDone={reload} disabled={!!data?.hymnSelected} />
      </div>
    </Card>
  );
}

// ── Panel 3: HGH Selection ────────────────────────────────────────────────────
function HGHSelectionPanel({ targetSunday }: { targetSunday: string }) {
  const { data, loading, error, reload } = useFetch<HghSelectionStatus>('/api/hgh-selection/status');
  const services = data?.services ?? [];
  const multi = services.length > 1;
  const subtitle = loading
    ? 'Loading…'
    : data
      ? multi
        ? `${services.length} services this week`
        : data.songSelected
          ? `Song selected for ${formatServiceDate(services[0]?.date ?? targetSunday)}`
          : `No song selected for ${formatServiceDate(services[0]?.date ?? targetSunday)}`
      : 'Loading…';

  return (
    <Card>
      <SectionHeader accent={T.amber} icon="✨" title="His Glory Heralds" subtitle={subtitle} />
      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && services.length > 0 && (
        <SelectionBody
          services={services.map(s => ({ date: s.date, selected: s.songSelected, title: s.title ?? null }))}
          accent={T.amber}
          selectedText="Song selected"
          missingText="No song selected"
        />
      )}
      {data && services.length === 0 && (
        <div style={{ fontSize: 13, color: T.muted, fontStyle: "italic", marginBottom: 12 }}>
          No service data found for {formatServiceDate(targetSunday)}
        </div>
      )}
      <div className="action-row">
        <SheetLink href={LINKS.hgh} label="Open His Glory Heralds Sheet" />
        <SheetLink href={LINKS.hghPlaylist} label="His Glory Heralds Playlist" />
        <RunButton route="/api/test/hgh-selection-reminder" label="Send Reminder" onDone={reload} disabled={!!data?.songSelected} />
      </div>
    </Card>
  );
}

// ── Zamar song row ────────────────────────────────────────────────────────────
function ZamarSongRow({ song, index }: { song: ZamarSong; index: number }) {
  return (
    <div className="song-row">
      <span className="song-row__index">{index}</span>
      {song.youtubeUrl
        ? <a href={song.youtubeUrl} target="_blank" rel="noreferrer" className="song-row__title song-row__link">
            {song.title}
          </a>
        : <span className="song-row__title">{song.title}</span>
      }
      <div className="song-row__meta">
        {song.section && <span className="pill">{song.section}</span>}
        {!song.youtubeUrl && <span className="warning-copy">no link</span>}
      </div>
    </div>
  );
}

// ── Panel 4: Zamar ────────────────────────────────────────────────────────────
function ZamarPanel() {
  const { data, loading, error, reload } = useFetch<ZamarStatus>('/api/zamar/status');

  const groups = ["P&W", "HGH", "Celestial"] as const;
  const groupMeta = {
    "P&W":       { color: T.indigo, label: "Shekinah Praise" },
    "HGH":       { color: T.amber,  label: "His Glory Heralds" },
    "Celestial": { color: T.purple, label: "Celestial Choir" },
  };

  const songs = data?.songs ?? [];
  // The services in the week: every date a song belongs to, plus the target
  // Sunday (always the main service). More than one → group by service.
  const dates = [...new Set([
    ...songs.map(s => s.serviceDate).filter((d): d is string => !!d),
    ...(data ? [data.targetSunday] : []),
  ])].sort();
  const multiService = dates.length > 1;

  // Renders a team's songs. `showEmpty` prints the "Nothing submitted yet"
  // placeholder — used for every team on a single-service week and for the
  // Sunday (where all teams are expected), but not for mid-week services a team
  // simply isn't part of.
  const teamBlock = (group: typeof groups[number], subset: ZamarSong[], showEmpty: boolean) => {
    if (subset.length === 0 && !showEmpty) return null;
    const { color, label } = groupMeta[group];
    return (
      <div key={group} style={{ marginBottom: 12 }}>
        <div className="subsection-label" style={{ color }}>{label}</div>
        {subset.length === 0
          ? <div style={{ fontSize: 12, color: T.muted, fontStyle: "italic" }}>Nothing submitted yet</div>
          : subset.map((song, i) => <ZamarSongRow key={i} song={song} index={i + 1} />)}
      </div>
    );
  };

  return (
    <Card>
      <SectionHeader
        accent={T.teal} icon="🎹" title="Zamar Band"
        subtitle={data && multiService ? `${dates.length} services this week` : "Compiles the worship set for band prep"}
      />
      {loading && <LoadingState />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data && !multiService && groups.map(group =>
        teamBlock(group, songs.filter(s => s.group === group), true)
      )}

      {data && multiService && (
        <div className="stack-16">
          {dates.map(date => {
            const isSunday = date === data.targetSunday;
            return (
              <div key={date}>
                <div style={{
                  fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
                  color: T.teal, paddingBottom: 5, borderBottom: `1px solid ${T.border}`, marginBottom: 10,
                }}>
                  {formatServiceDateShort(date)}
                </div>
                {groups.map(group =>
                  teamBlock(group, songs.filter(s => s.serviceDate === date && s.group === group), isSunday)
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="action-row">
        <SheetLink href={LINKS.zamar} label="Zamar Doc" />
        <RunButton route="/api/test/zamar-prep" label="Send Reminder" onDone={reload} />
      </div>
    </Card>
  );
}

// ── Panel 5: HGH Gap Report ───────────────────────────────────────────────────
// Opt-out/opt-in requests go through the same PIN flow as RunButton.
function useOptOutToggle(onDone: () => void) {
  const { showPinModal } = useAuth();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggle(song: GapSong, optOut: boolean) {
    async function send(pin?: string) {
      setPendingId(song.videoId);
      setError(null);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (pin) headers['x-dashboard-pin'] = pin;
        const res = optOut
          ? await fetch('/api/hgh/opt-outs', {
              method: 'POST',
              headers,
              body: JSON.stringify({ videoId: song.videoId, title: song.title }),
            })
          : await fetch(`/api/hgh/opt-outs/${encodeURIComponent(song.videoId)}`, { method: 'DELETE', headers });
        if (res.status === 401) {
          setPendingId(null);
          showPinModal(send, 'Wrong PIN — try again');
          return;
        }
        const body = await res.json().catch(() => ({}));
        if (!res.ok || body.ok === false) throw new Error(body.message ?? `Server error ${res.status}`);
        onDone();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Network error — is the server running?');
      }
      setPendingId(null);
    }
    showPinModal(send);
  }

  return { toggle, pendingId, error };
}

function GapSongRow({ song, index, actionLabel, busy, dimmed, onAction }: {
  song: GapSong;
  index?: number;
  actionLabel: string;
  busy: boolean;
  dimmed?: boolean;
  onAction: () => void;
}) {
  return (
    <div className="song-row" style={{ padding: "8px 4px", alignItems: "center", opacity: dimmed ? 0.6 : 1 }}>
      {index !== undefined && <span className="song-row__index" style={{ width: 22 }}>{index}</span>}
      {song.url
        ? <a href={song.url} target="_blank" rel="noreferrer" className="song-row__title song-row__link">
            {song.title}
          </a>
        : <span className="song-row__title">{song.title}</span>
      }
      <button type="button" className="row-action-button" onClick={onAction} disabled={busy}>
        {busy ? "…" : actionLabel}
      </button>
    </div>
  );
}

function GapTrackerPanel() {
  const { data, loading, error, reload } = useFetch<HghStatus>('/api/hgh/status');
  const [expanded, setExpanded] = useState(false);
  const [showOptedOut, setShowOptedOut] = useState(false);
  const { toggle, pendingId, error: toggleError } = useOptOutToggle(() => reload());

  const total        = data?.totalPlaylistSongs ?? 0;
  const ministered   = data?.ministeredTitles?.length ?? 0;
  const unministered = data?.unministeredSongs ?? [];
  const optedOut     = data?.optedOutSongs ?? [];
  // Opted-out songs are out of scope, so progress is measured against the rest.
  const inScope      = total - optedOut.length;
  const pct          = inScope > 0 ? Math.round((ministered / inScope) * 100) : 0;
  const visible      = expanded ? unministered : unministered.slice(0, 3);
  const progressStyle = {
    width: `${pct}%`,
    background: `linear-gradient(90deg, ${T.green}, ${T.teal})`,
  } satisfies CSSProperties;

  return (
    <Card className="dashboard-span-full">
      <SectionHeader accent={T.yellow} icon="🔍" title="His Glory Heralds Gap Report" subtitle="Shows songs not yet ministered from the playlist" />

      {loading && !data && <LoadingState />}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data && (
        <>
          <div className="stat-grid" style={{ marginBottom: 18 }}>
            {[
              { label: "In Playlist",  value: total,              color: T.text },
              { label: "Ministered",   value: ministered,         color: T.green },
              { label: "Remaining",    value: unministered.length, color: T.yellow },
            ].map(stat => (
              <div key={stat.label} className="stat-card">
                <div className="stat-card__value" style={{ color: stat.color }}>{stat.value}</div>
                <div className="stat-card__label">{stat.label}</div>
              </div>
            ))}
          </div>

          <div className="progress-track">
            <div className="progress-bar" style={progressStyle} />
          </div>

          {data.suggestedNext && (
            <div className="callout">
              <div className="callout__label">SUGGESTED NEXT</div>
              {data.suggestedNext.url
                ? <a href={data.suggestedNext.url} target="_blank" rel="noreferrer" className="callout__link">
                    {data.suggestedNext.title}
                  </a>
                : <span className="callout__title">{data.suggestedNext.title}</span>
              }
            </div>
          )}

          {toggleError && (
            <div className="state-copy" style={{ color: T.red, marginBottom: 10 }}>{toggleError}</div>
          )}

          {unministered.length > 0 && (
            <>
              <div className="subsection-label" style={{ fontSize: 12, color: T.muted, marginBottom: 10 }}>
                Unministered Songs
              </div>
              <div className="song-list">
                {visible.map((song, i) => (
                  <GapSongRow
                    key={song.videoId}
                    song={song}
                    index={i + 1}
                    actionLabel="Opt out"
                    busy={pendingId === song.videoId}
                    onAction={() => toggle(song, true)}
                  />
                ))}
              </div>
              {unministered.length > 3 && (
                <button type="button" onClick={() => setExpanded(e => !e)} className="ghost-button">
                  {expanded ? "Show less ↑" : `Show all ${unministered.length} songs ↓`}
                </button>
              )}
            </>
          )}

          {optedOut.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <button
                type="button"
                onClick={() => setShowOptedOut(v => !v)}
                className="ghost-button"
                style={{ color: T.muted, marginTop: 0 }}
              >
                {showOptedOut ? "▾" : "▸"} Opted out ({optedOut.length}) — hidden from the list and email
              </button>
              {showOptedOut && (
                <div className="song-list" style={{ marginTop: 8 }}>
                  {optedOut.map(song => (
                    <GapSongRow
                      key={song.videoId}
                      song={song}
                      actionLabel="Opt back in"
                      dimmed
                      busy={pendingId === song.videoId}
                      onAction={() => toggle(song, false)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <div className="action-row">
        <SheetLink href={LINKS.hgh} label="His Glory Heralds Sheet" />
        <SheetLink href={LINKS.hghPlaylist} label="YouTube Playlist" />
        <RunButton route="/api/test/hgh-gap-tracker" label="Send Gap Report" onDone={reload} />
      </div>
    </Card>
  );
}

// ── Overview ──────────────────────────────────────────────────────────────────
export function Overview({ targetSunday }: { targetSunday: string }) {
  return (
    <div className="dashboard-grid">
      <PWPanel targetSunday={targetSunday} />
      <CelestialPanel targetSunday={targetSunday} />
      <HGHSelectionPanel targetSunday={targetSunday} />
      <ZamarPanel />
      <GapTrackerPanel />
    </div>
  );
}
