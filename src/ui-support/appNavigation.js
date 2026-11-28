import { DEFAULT_SETTINGS, isPrivateModeEnabled } from '../core/constants.js';

export function createInitialAppState(initialIntent, initialScreen = 'main') {
  return {
    screen: initialIntent ? 'playing' : initialScreen,
    pendingIntent: initialIntent ?? null,
  };
}

export function shouldRenderAppFrame(screen, privateMode = DEFAULT_SETTINGS.privateMode) {
  return screen !== 'playing' || !isPrivateModeEnabled(privateMode);
}

export function appNavigationReducer(state, action) {
  if (action.type === 'navigate') return { ...state, screen: action.screen };
  if (action.type === 'play') return { screen: 'playing', pendingIntent: action.intent };
  if (action.type === 'play-started') return { ...state, pendingIntent: null };
  return state;
}
