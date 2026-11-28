import React from 'react';
import { Box } from 'ink';
import SelectInput from 'ink-select-input';
import { MENU_ITEMS } from '../core/constants.js';

// No Exit row — esc already exits from here (App.jsx's own escape handler
// fires exitCleanly whenever screen === 'main'), so a click-to-exit item
// would just be a second way to do the same thing.
export default function Menu({ onNavigate }) {
  return (
    <Box flexDirection="column">
      <SelectInput items={MENU_ITEMS} onSelect={(item) => onNavigate(item.value)} />
    </Box>
  );
}
