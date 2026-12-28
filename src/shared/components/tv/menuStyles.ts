/**
 * How the menus mark things, so every menu reads the same way:
 * gold is only for the chosen item and the main button, a setting that is on (or the view being
 * shown) is a lighter grey, and where the remote is has its own light outline (src/tv/tv.css).
 */
export const QUIET = 'bg-white/5 hover:bg-white/10 border-white/10 text-neutral-300';
const CHOSEN = 'bg-accent/15 border-accent text-white';
const ON = 'bg-white/15 hover:bg-white/20 border-white/25 text-white';

/** The mosque, surah, reciter or language in use */
export const choice = (chosen: boolean): string => (chosen ? CHOSEN : QUIET);
/** A setting that is on or off, or a tab that picks what the list shows */
export const toggle = (on: boolean): string => (on ? ON : QUIET);
