import React, { useState, useEffect } from 'react';
import { Box, Text, useInput } from 'ink';
import TextInput from 'ink-text-input';
import SkipList from './SkipList.jsx';
import StatusText from './StatusText.jsx';
import { DIVIDER_ITEM } from '../ui-support/divider.js';
import { theme } from '../ui-support/theme.js';
import { buildSearchResultRows } from '../ui-support/searchResultRows.js';
import { ViewHeading } from './AppDisplay.jsx';
import { DEFAULT_SETTINGS } from '../core/constants.js';

// The shared Search -> List -> Listen -> Pick flow. Reused across several
// call sites: an ambiguous free-text play (confirm = play now), song-alias
// create/edit (confirm = save alias), and playlist add/edit (confirm = add or
// replace a slot). `onConfirm` differs between them; `onSaveAlias` and
// `onAddToPlaylist` are optional extras so a one-off search can *also* be
// pinned as a permanent shortcut in the same motion, without redoing it later.
export default function Picker({
  initialQuery = '',
  top = DEFAULT_SETTINGS.top,
  resolver,
  player,
  onConfirm,
  onCancel,
  onSaveAlias,
  onAddToPlaylist,
  playlists = [],
  showHelpMessages = DEFAULT_SETTINGS.showHelpMessages,
}) {
  const [query, setQuery] = useState(initialQuery);
  const [phase, setPhase] = useState(initialQuery ? 'searching' : 'typing');
  const [results, setResults] = useState([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);
  // 'warning' for bad/duplicate input (the user can just fix it and retry),
  // 'error' for a genuine system failure (mpv/network), 'success' otherwise.
  const [statusLevel, setStatusLevel] = useState('success');
  const [pendingCandidate, setPendingCandidate] = useState(null);
  const [aliasInput, setAliasInput] = useState('');

  const showStatus = (message, level = 'success') => {
    setStatus(message);
    setStatusLevel(level);
  };

  useEffect(() => {
    if (phase !== 'searching') return undefined;
    let cancelled = false;
    resolver
      .search(query, top)
      .then((items) => {
        if (cancelled) return;
        setResults(items);
        setIndex(0);
        setPhase('listing');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        setPhase('typing');
      });
    return () => {
      cancelled = true;
    };
  }, [phase, query, top, resolver]);

  useInput(
    (input, key) => {
      if (key.escape) return onCancel();
      if (phase !== 'listing') return;
      // Any interaction here invalidates whatever status was left over from
      // a previous attempt — moving the cursor, previewing, or starting a
      // fresh a/p flow are all "new actions," so nothing stale should carry
      // forward into what happens next.
      showStatus(null);
      if (key.upArrow) setIndex((i) => Math.max(0, i - 1));
      if (key.downArrow) setIndex((i) => Math.min(results.length - 1, i + 1));
      if (input === ' ') {
        const candidate = results[index];
        // Deliberately still a direct stream (not download-then-play): this is
        // a quick audition across several candidates, not the confirmed play,
        // so speed matters more than the extra reliability would here. Still
        // needs a .catch — an unhandled rejection here would crash the whole
        // session if mpv fails to resolve the URL. A real system failure, not
        // a validation problem, so it's an error, not a warning.
        if (candidate) {
          player
            .loadAndPlay(resolver.toWatchUrl(candidate.videoId))
            .catch((err) => showStatus(`Preview failed: ${err.message}`, 'error'));
        }
      }
      if (input === 'a' && onSaveAlias) {
        setPendingCandidate(results[index]);
        setPhase('namingAlias');
      }
      if (input === 'p' && onAddToPlaylist) {
        setPendingCandidate(results[index]);
        setPhase('choosingPlaylist');
      }
      if (key.return) {
        const candidate = results[index];
        if (candidate) onConfirm(candidate);
      }
    },
    { isActive: phase !== 'namingAlias' && phase !== 'choosingPlaylist' },
  );

  // State: `phase` is a real state machine (typing -> searching -> listing
  // -> namingAlias/choosingPlaylist, each with its own valid transitions and
  // rendering) — informal on purpose, as plain branches below rather than
  // separate State classes. Formalizing it would be ceremony, not a real
  // improvement, for a component this size.
  if (phase === 'typing') {
    return (
      <Box flexDirection="column">
        <Text>Search: </Text>
        <TextInput
          value={query}
          onChange={(value) => {
            setError(null);
            setQuery(value);
          }}
          onSubmit={() => setPhase('searching')}
        />
        <StatusText message={error} level="error" />
      </Box>
    );
  }

  if (phase === 'searching') {
    return <Text color={theme.dim}>Searching for "{query}"...</Text>;
  }

  if (phase === 'namingAlias') {
    return (
      <Box flexDirection="column">
        <Text>Alias for "{pendingCandidate.title}":</Text>
        <TextInput
          value={aliasInput}
          onChange={setAliasInput}
          onSubmit={async () => {
            try {
              await onSaveAlias(pendingCandidate, aliasInput.trim());
              showStatus(`Saved alias "${aliasInput.trim()}"`, 'success');
            } catch (err) {
              // A bad/duplicate token — the user can just pick a different
              // one, not a system failure.
              showStatus(err.message, 'warning');
            }
            setAliasInput('');
            setPhase('listing');
          }}
        />
        {showHelpMessages && <Text color={theme.dim}>(esc to cancel)</Text>}
      </Box>
    );
  }

  if (phase === 'choosingPlaylist') {
    const items = [
      ...playlists.map((name) => ({ label: name, value: name })),
      ...(playlists.length > 0 ? [DIVIDER_ITEM] : []),
      { label: '‹ Cancel', value: '__back__' },
    ];
    return (
      <Box flexDirection="column">
        <Text>Add "{pendingCandidate.title}" to which playlist?</Text>
        {showHelpMessages && playlists.length === 0 && <Text color={theme.dim}>No playlists yet — create one from New Playlist.</Text>}
        <SkipList
          items={items}
          onSelect={async (item) => {
            if (item.value !== '__back__') {
              try {
                await onAddToPlaylist(pendingCandidate, item.value);
                showStatus(`Added to "${item.value}"`, 'success');
              } catch (err) {
                // Already in this playlist, or similar — a validation
                // problem, not a system failure.
                showStatus(err.message, 'warning');
              }
            }
            setPhase('listing');
          }}
        />
      </Box>
    );
  }

  const hints = ['↑/↓ select', 'space to preview', 'enter to confirm'];
  if (onSaveAlias) hints.push('a to save as alias');
  if (onAddToPlaylist) hints.push('p to add to playlist');
  hints.push('esc to cancel');
  const resultRows = buildSearchResultRows(results);

  return (
    <Box flexDirection="column">
      <ViewHeading>Results</ViewHeading>
      {results.length === 0 && <Text color={theme.warning}>⚠ No results found — press esc and try a different search.</Text>}
      {results.map((result, i) => {
        const prefix = i === index ? '❯ ' : '  ';
        const row = resultRows[i];
        const rowColor = i === index ? theme.selected : undefined;
        return (
          <Box key={result.videoId} flexDirection="row" flexWrap="nowrap">
            <Box width={2} flexShrink={0}><Text color={rowColor}>{prefix}</Text></Box>
            <Box width={row.titleColumnWidth} flexShrink={0}><Text color={rowColor}>{row.title}</Text></Box>
            {row.duration && <Text color={rowColor}>{row.duration}</Text>}
          </Box>
        );
      })}
      {showHelpMessages && results.length > 0 && <Text color={theme.dim}>({hints.join(' · ')})</Text>}
      <StatusText message={status} level={statusLevel} />
    </Box>
  );
}
