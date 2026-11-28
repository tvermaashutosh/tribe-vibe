import { NormalizeState } from './normalize.js';
import { FlagsState } from './flags.js';
import { ClassifyState } from './classify.js';
import { ResolveState } from './resolve.js';

const pipeline = new NormalizeState(
  new FlagsState(
    new ClassifyState(
      new ResolveState(),
    ),
  ),
);

// Each state owns its transition to the next state. Flags are extracted
// before classification, and literal-query mode skips classification while
// still transitioning to the final resolver.
export function resolveIntent(rawArgs, { aliasRepo, playlistRepo }) {
  return pipeline.transition({
    rawArgs,
    aliasRepo,
    playlistRepo,
  });
}

// The single entry point for "resolve one line of typed input" — used
// identically by the typed CLI and every Ink screen that offers a text box
// with this grammar (Play, and playlist add/replace-song). Keeping this in
// one place is what makes "-q and -l work the same everywhere" true by
// construction rather than by remembering to copy checks into every screen
// that has a text box.
export function resolveTypedInput(text, { aliasRepo, playlistRepo }) {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { kind: 'empty', deterministic: false, modifiers: {} };

  return resolveIntent(tokens, { aliasRepo, playlistRepo });
}
