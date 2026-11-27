import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Rounded OSIF monogram, contained within Android's central adaptive-icon safe zone.
const assets=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../assets');
const letters=`<g fill="none" stroke-width="44" stroke-linecap="round" stroke-linejoin="round">
<rect x="294" y="274" width="176" height="210" rx="88" stroke="#D0FEF5"/>
<path d="M726 291C685 260 581 267 579 326C577 389 729 364 731 431C733 490 625 507 578 469" stroke="#FAB2EA"/>
<path d="M311 571H449M380 571V770M311 770H449" stroke="#FAB2EA"/>
<path d="M589 770V571H734M589 663H704" stroke="#D0FEF5"/>
</g><circle cx="764" cy="513" r="18" fill="#52FFB8"/>`;
const svg=background=>`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${background?'<rect width="1024" height="1024" fill="#4A051C"/>':''}${letters}</svg>`;
fs.writeFileSync(path.join(assets,'icon.svg'),svg(true));
fs.writeFileSync(path.join(assets,'adaptive-icon.svg'),svg(false));
console.log('Generated Sorbet & Velvet icon sources. Export matching 1024px PNGs for Expo.');
