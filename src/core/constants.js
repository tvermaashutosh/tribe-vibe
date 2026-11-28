import { getPlatform } from '../platform/index.js';
import { theme } from '../ui-support/theme.js';

// Control actions never take a search target, so they're only ever invoked
// as `tv -flag` (meant for hotkey binding) — never part of the typed play grammar.
export const CONTROL_FLAGS = ['pause', 'resume', 'next', 'prev', 'shuffle'];

export const DEFAULT_SETTINGS = Object.freeze({ top: 5, concurrentDownloads: 2, showHelpMessages: false, privateMode: true });
export const DEFAULT_PLAYLIST_DOWNLOAD_CONCURRENCY = 1;
export const DEFAULT_PRIVATE_MODE = DEFAULT_SETTINGS.privateMode;

// Only an explicit false opts out of private mode; missing or null values
// keep the app's default-on behavior.
export function isPrivateModeEnabled(value) {
  return value !== false;
}

// Pipeline token flags are extracted case-insensitively after normalization.
export const LOOP_FLAG_RE = /^--?(l|loop)(?:=(.+))?$/i;
export const LITERAL_QUERY_FLAG_RE = /^--?(q|query)$/i;

// Conventional 128+signum exit codes — shared by every place in the app that
// needs to exit with the "correct" code after handling a signal itself,
// rather than letting Node's own default disposition (which wouldn't run
// any of this app's own cleanup first) decide.
export const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGHUP: 129, SIGTERM: 143 };

// The two external binaries this app shells out to — shared so the literal
// never drifts between the several places that spawn them, search PATH for
// them, or just need to name them in a diagnostic message.
export const MPV_BINARY = 'mpv';
export const YTDLP_BINARY = 'yt-dlp';

// YouTube error signatures are checked in order; the first matching
// signature enriches the original yt-dlp error.
export const ERROR_SIGNATURES = [
  {
    test: (message) => /HTTP Error 403|Forbidden/i.test(message),
    enrich: (message, ytDlpConfigHint) =>
      `${message}\nA 403 usually means YouTube changed which player clients still work, not a stale yt-dlp — try: yt-dlp -U\nCheck ${ytDlpConfigHint} (player_client / remote-components) too.`,
  },
  {
    test: (message) => /Requested format is not available/i.test(message),
    enrich: (message, ytDlpConfigHint) =>
      `${message}\nYouTube may have changed what formats it serves — try: yt-dlp -U, then yt-dlp -F <url> to see what's actually offered.\nCheck ${ytDlpConfigHint} (player_client / remote-components) too.`,
  },
  {
    test: (message) => /timed out|timeout/i.test(message),
    enrich: (message) => `${message}\nLooks like a slow/flaky connection — worth just trying again.`,
  },
];
export const NETWORK_TIMEOUT_ARGS = ['--socket-timeout', '10', '--retries', '3', '--fragment-retries', '3'];

export const STATUS_ICON = { success: '✓', warning: '⚠', error: '✗' };
export const STATUS_COLOR = { success: theme.success, warning: theme.warning, error: theme.error };

export const ANSI_CODES = {
  red: 31,
  green: 32,
  yellow: 33,
  blue: 34,
  magenta: 35,
  cyan: 36,
  gray: 90,
};
export const RESET = 39;

export const DIVIDER_ITEM = { label: '─'.repeat(30), value: '__divider__', divider: true };
export const ELLIPSIS = '…';
export const TAKEN_AS_LABEL = {
  artist: 'an artist alias',
  song: 'a song alias',
  playlist: 'a playlist name',
};

export const STALE_AFTER_MS = 10 * 60 * 1000;
export const HEARTBEAT_INTERVAL_MS = 30 * 1000;
export const OWNER_FILE = 'owner.json';

export const EXCEL_EXPORT_FILE_NAME = 'tribe-vibe-export.xlsx';
export const EXCEL_HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };

export const ABOUT_PDF_EXPORT_FILE_NAME = 'tribe-vibe-about.pdf';
export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;
export const LEFT_MARGIN = 54;
export const TOP_MARGIN = 54;
export const REGULAR = 'F1';
export const BOLD = 'F2';
export const SYMBOL = 'F3';
export const ARROW = '→';
export const ARROW_SYMBOL_BYTE = 0xae;

// WinAnsiEncoding (cp1252) codes for the typographic characters used by the
// About PDF beyond plain ASCII.
export const WINANSI_EXTRA = {
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '…': 0x85,
};

export const ABOUT_PDF_CONTENT = [
  { text: 'tribe-vibe', font: BOLD, size: 16 },
  { text: 'A keyboard-first CLI music player wrapping mpv. Type an alias, mpv plays it.', font: REGULAR, size: 9 },
  { blank: true },
  { text: 'What It Is', font: BOLD, size: 11 },
  { text: '• Wraps yt-dlp and mpv behind one namespace for song aliases, artist aliases, and playlists.', font: REGULAR, size: 9 },
  { text: '• Song aliases pin a YouTube video ID, not a search string, so they never drift if', font: REGULAR, size: 9 },
  { text: '  search rankings change later.', font: REGULAR, size: 9 },
  { text: '• Every confirmed play runs mpv as a real foreground process attached to the terminal:', font: REGULAR, size: 9 },
  { text: '  native progress bar, native keybindings (space, arrows, q), nothing reimplemented.', font: REGULAR, size: 9 },
  { text: '• Private mode hides playback headings and song titles; file paths remain visible.', font: REGULAR, size: 9 },
  { blank: true },
  { text: 'Design Patterns', font: BOLD, size: 11 },
  { text: '• Adapter — PlatformAdapter (per-OS paths), Player (wraps mpv’s IPC protocol)', font: REGULAR, size: 9 },
  { text: '• Proxy — MpvIpcClient stands in for the real mpv process across an IPC socket', font: REGULAR, size: 9 },
  { text: '• Factory — getPlatform() selects the right adapter for the current OS', font: REGULAR, size: 9 },
  { text: '• Builder — buildIntent() assembles the play intent step by step from parsed input', font: REGULAR, size: 9 },
  { text: '• Singleton/Supervisor — MpvDaemonSupervisor ensures exactly one background daemon', font: REGULAR, size: 9 },
  { text: '• Strategy — YoutubeResolver; today’s source is YouTube, swappable behind one interface', font: REGULAR, size: 9 },
  { text: '• Chain of Responsibility — enrichError() tries ordered yt-dlp failure signatures', font: REGULAR, size: 9 },
  { text: '• State — pipeline stages pass context forward; Picker’s phase drives valid UI transitions', font: REGULAR, size: 9 },
  { text: '• Pipeline — normalize → flags → classify → resolve, each stage owns its next state', font: REGULAR, size: 9 },
  { text: '• Command — commandRegistry unifies every hotkey action into one dispatch table', font: REGULAR, size: 9 },
  { text: '• Repository — alias/playlist/settings storage decoupled from JSON file details', font: REGULAR, size: 9 },
  { text: '• Facade — cli.js is a thin orchestrator; no business logic lives there', font: REGULAR, size: 9 },
  { blank: true },
  { text: 'Low-Level Design', font: BOLD, size: 11 },
  { text: '• Repository layer (src/repository/): AliasRepository, PlaylistRepository,', font: REGULAR, size: 9 },
  { text: '  SettingsRepository. Plain JSON under the OS config dir, written via', font: REGULAR, size: 9 },
  { text: '  temp-file-then-rename for corruption safety.', font: REGULAR, size: 9 },
  { text: '• Pipeline (src/pipeline/): normalize → flags → classify → resolve; each state', font: REGULAR, size: 9 },
  { text: '  controls its next transition. Token order, case, and whitespace never matter.', font: REGULAR, size: 9 },
  { text: '• Player layer (src/player/): two mpv processes, on purpose. A foreground mpv', font: REGULAR, size: 9 },
  { text: '  (playForeground.js) for every confirmed play — inherited stdio, mpv owns the', font: REGULAR, size: 9 },
  { text: '  terminal. A background daemon (mpvDaemonSupervisor.js) for hotkeys and the', font: REGULAR, size: 9 },
  { text: '  Picker’s preview, controlled over mpv’s own JSON IPC socket.', font: REGULAR, size: 9 },
  { text: '• Platform layer (src/platform/): one adapter per OS resolves config/cache/downloads', font: REGULAR, size: 9 },
  { text: '  paths and hotkey tooling.', font: REGULAR, size: 9 },
  { text: '• Resolver (src/resolvers/): wraps yt-dlp for search and confirmed-play downloads.', font: REGULAR, size: 9 },
  { text: '  Confirmed plays download tracks locally before foreground mpv starts; Picker previews', font: REGULAR, size: 9 },
  { text: '  stream directly to the background daemon for quick auditioning.', font: REGULAR, size: 9 },
  { blank: true },
  { text: 'Data and Storage', font: BOLD, size: 11 },
  { text: '• aliases.json, playlists.json, settings.json live under the OS config directory.', font: REGULAR, size: 9 },
  { text: '• Downloaded audio is cached under the OS cache directory, keyed by video ID, for the', font: REGULAR, size: 9 },
  { text: '  rest of that session. A process attempts cache cleanup only when it acquires the session lock;', font: REGULAR, size: 9 },
  { text: '  concurrent processes skip cleanup to protect downloads and playback in progress.', font: REGULAR, size: 9 },
  { text: '• New and changed alias/playlist entries get an updatedAt; lists sort newest first.', font: REGULAR, size: 9 },
  { text: '  Older entries without a timestamp sort last.', font: REGULAR, size: 9 },
  { blank: true },
  { text: 'Generated by tribe-vibe — Settings → About', font: REGULAR, size: 7 },
];

export const MENU_ITEMS = [
  { label: 'Play', value: 'play' },
  { label: 'Songs', value: 'songs' },
  { label: 'Playlists', value: 'playlists' },
  { label: 'Artists', value: 'artists' },
  { label: 'Settings', value: 'settings' },
];
export const SETTING_LABEL = { top: 'result count', concurrentDownloads: 'concurrent downloads' };
export const SCREEN_LABEL = { song: 'Songs', artist: 'Artists' };

export const LOG_PATH = getPlatform().getDebugLogPath();
