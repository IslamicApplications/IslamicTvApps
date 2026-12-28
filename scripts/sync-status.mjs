// Prints what the nightly sync writes to sync.json on the site, for the TVs to read:
//   checked: when the prayer times were last read from their sources without a problem
//   data:    the date of the times themselves (the last day anything changed)
import fs from 'node:fs';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../src/shared/data/${name}.json`, import.meta.url), 'utf8'));
const dates = [read('awqat').fetched, ...Object.values(read('mosqueTimetables')).map((m) => m.fetched)];
process.stdout.write(JSON.stringify({ checked: new Date().toISOString().slice(0, 10), data: dates.sort().at(-1) }));
