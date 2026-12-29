import { itemSize } from '../miniroomCatalog.js';

const symbols = {
  bed: `<symbol id="art-bed" viewBox="0 0 120 80">
    <ellipse cx="60" cy="73" rx="53" ry="5" fill="#7c6257" opacity=".16"/>
    <path d="M9 24h104v45H9z" fill="#a87556" stroke="#76503f" stroke-width="2"/>
    <path d="M14 18h92v39H14z" fill="#fffdf5" stroke="#c7a58e" stroke-width="2"/>
    <rect x="18" y="22" width="29" height="18" rx="7" fill="#fff" stroke="#e1c9b8"/>
    <path d="M51 23h50v32H51z" fill="#f3a7b8"/>
    <path d="M55 27h42M55 34h42M55 41h42" stroke="#e88da5" stroke-width="2" opacity=".65"/>
    <path d="M13 62v10M107 62v10" stroke="#76503f" stroke-width="4" stroke-linecap="round"/>
    <path d="M9 29h104" stroke="#d59a75" stroke-width="3"/>
  </symbol>`,
  sofa: `<symbol id="art-sofa" viewBox="0 0 110 72">
    <ellipse cx="55" cy="66" rx="49" ry="4" fill="#6c5960" opacity=".16"/>
    <rect x="10" y="8" width="90" height="43" rx="14" fill="#9fc9d8" stroke="#668fa3" stroke-width="2"/>
    <rect x="17" y="14" width="34" height="27" rx="8" fill="#c5e2e9"/>
    <rect x="59" y="14" width="34" height="27" rx="8" fill="#c5e2e9"/>
    <path d="M7 39h96v20H7z" fill="#8db9ca" stroke="#668fa3" stroke-width="2"/>
    <rect x="3" y="31" width="15" height="29" rx="7" fill="#a9d0dc" stroke="#668fa3" stroke-width="2"/>
    <rect x="92" y="31" width="15" height="29" rx="7" fill="#a9d0dc" stroke="#668fa3" stroke-width="2"/>
    <path d="M18 59v7M92 59v7" stroke="#596f7a" stroke-width="4" stroke-linecap="round"/>
    <path d="M25 45h60" stroke="#d8edf1" stroke-width="2" stroke-linecap="round"/>
  </symbol>`,
  desk: `<symbol id="art-desk" viewBox="0 0 110 70">
    <ellipse cx="55" cy="65" rx="48" ry="4" fill="#6c5960" opacity=".14"/>
    <path d="M8 18h94v13H8z" fill="#c58e62" stroke="#80573f" stroke-width="2"/>
    <path d="M15 31h9v34h-9zM86 31h9v34h-9z" fill="#a87552" stroke="#80573f" stroke-width="2"/>
    <path d="M72 31h20v25H72z" fill="#b98260" stroke="#80573f" stroke-width="2"/>
    <path d="M76 38h12M76 46h12" stroke="#e0b18a" stroke-width="2"/>
    <circle cx="82" cy="42" r="1.5" fill="#6f4c3b"/><circle cx="82" cy="50" r="1.5" fill="#6f4c3b"/>
    <path d="M25 10h30v8H25z" fill="#f7f1d8" stroke="#b9a98b"/>
    <path d="M30 13h20" stroke="#d5c49e"/>
    <path d="M65 7h12v11H65z" fill="#f4f7f5" stroke="#8ca8ae"/>
    <path d="M77 10q7 0 5 5t-5 2" fill="none" stroke="#8ca8ae" stroke-width="2"/>
  </symbol>`,
  chair: `<symbol id="art-chair" viewBox="0 0 52 70">
    <ellipse cx="26" cy="66" rx="21" ry="3" fill="#6c5960" opacity=".14"/>
    <path d="M10 5h32v31H10z" fill="#d5a276" stroke="#80573f" stroke-width="2"/>
    <path d="M15 10h22v20H15z" fill="#f2c99f"/>
    <path d="M7 34h38v12H7z" fill="#c58e62" stroke="#80573f" stroke-width="2"/>
    <path d="M12 46l-4 19M40 46l4 19M17 46v15M35 46v15" stroke="#80573f" stroke-width="4" stroke-linecap="round"/>
    <path d="M12 10v20M40 10v20" stroke="#a87552" stroke-width="3"/>
  </symbol>`,
  bookshelf: `<symbol id="art-bookshelf" viewBox="0 0 80 120">
    <ellipse cx="40" cy="115" rx="34" ry="4" fill="#6c5960" opacity=".14"/>
    <rect x="5" y="3" width="70" height="110" rx="3" fill="#a87552" stroke="#70503f" stroke-width="2"/>
    <rect x="11" y="10" width="58" height="94" fill="#f3dfc2"/>
    <path d="M11 39h58M11 69h58M11 99h58" stroke="#80573f" stroke-width="4"/>
    <path d="M16 17h8v20h-8z" fill="#e88da5"/><path d="M26 14h7v23h-7z" fill="#8db9ca"/><path d="M35 19h9v18h-9z" fill="#f2c66d"/><path d="M47 15h6v22h-6z" fill="#a8c99a"/><path d="M55 18h10v19H55z" fill="#b7a1d4"/>
    <path d="M16 48h10v19H16z" fill="#8db9ca"/><path d="M29 45h7v22h-7z" fill="#f2c66d"/><path d="M39 50h12v17H39z" fill="#e88da5"/><path d="M54 46h7v21h-7z" fill="#a8c99a"/>
    <path d="M16 79h8v18h-8z" fill="#b7a1d4"/><path d="M27 76h10v21H27z" fill="#e88da5"/><path d="M40 81h7v16h-7z" fill="#8db9ca"/><path d="M51 77h15v20H51z" fill="#f2c66d"/>
    <path d="M8 8v99M72 8v99" stroke="#d5a276" stroke-width="2"/>
  </symbol>`,
  tv: `<symbol id="art-tv" viewBox="0 0 96 70">
    <ellipse cx="48" cy="66" rx="39" ry="3" fill="#6c5960" opacity=".14"/>
    <path d="M35 10 23 1M61 10 73 1" stroke="#687b84" stroke-width="2" stroke-linecap="round"/>
    <circle cx="22" cy="2" r="2" fill="#f2c66d"/><circle cx="74" cy="2" r="2" fill="#f2c66d"/>
    <rect x="5" y="10" width="86" height="49" rx="7" fill="#8fa8b2" stroke="#536c78" stroke-width="2"/>
    <rect x="11" y="16" width="57" height="36" rx="5" fill="#d9f0e9" stroke="#536c78" stroke-width="2"/>
    <path d="M17 22h42M17 28h30" stroke="#fff" stroke-width="3" opacity=".65" stroke-linecap="round"/>
    <circle cx="79" cy="23" r="5" fill="#f2c66d" stroke="#536c78"/><circle cx="79" cy="39" r="5" fill="#f2c66d" stroke="#536c78"/>
    <path d="M75 51h8M18 59v7M78 59v7" stroke="#536c78" stroke-width="3" stroke-linecap="round"/>
  </symbol>`,
  computer: `<symbol id="art-computer" viewBox="0 0 90 80">
    <ellipse cx="45" cy="76" rx="37" ry="3" fill="#6c5960" opacity=".14"/>
    <rect x="8" y="4" width="74" height="51" rx="6" fill="#c5d4d5" stroke="#687f86" stroke-width="2"/>
    <rect x="14" y="10" width="62" height="37" rx="3" fill="#a9d8dd" stroke="#687f86" stroke-width="2"/>
    <path d="M20 17h34M20 23h45M20 29h26" stroke="#e9f8f5" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <circle cx="70" cy="47" r="2" fill="#e88da5"/>
    <path d="M38 55h14v9H38zM29 64h32v5H29z" fill="#9fb3b8" stroke="#687f86" stroke-width="2"/>
    <path d="M12 70h66l-5 8H17z" fill="#e8eeeb" stroke="#687f86" stroke-width="2"/>
    <path d="M23 73h42M27 76h34" stroke="#a4b5b7" stroke-width="1.5"/>
  </symbol>`,
  lamp: `<symbol id="art-lamp" viewBox="0 0 48 100">
    <ellipse cx="24" cy="95" rx="18" ry="4" fill="#6c5960" opacity=".14"/>
    <path d="M24 37v53" stroke="#7d8e8c" stroke-width="4"/>
    <path d="M10 92h28l5 5H5z" fill="#9fb3b8" stroke="#687f86" stroke-width="2"/>
    <path d="M10 5h28l9 30H1z" fill="#f2c66d" stroke="#b78b45" stroke-width="2"/>
    <path d="M12 10h24l5 20H7z" fill="#ffe6a3"/>
    <path d="M7 30h34" stroke="#b78b45" stroke-width="3" stroke-linecap="round"/>
    <circle cx="24" cy="35" r="4" fill="#fff2b8"/>
    <path d="M15 42 7 58M33 42l8 16" stroke="#fff2b8" stroke-width="2" opacity=".45"/>
  </symbol>`,
  plant: `<symbol id="art-plant" viewBox="0 0 56 82">
    <ellipse cx="28" cy="78" rx="22" ry="3" fill="#6c5960" opacity=".14"/>
    <path d="M28 49V19M28 38 14 25M28 33l14-14M28 45 12 39M28 27l-9-13" stroke="#5f9272" stroke-width="3" stroke-linecap="round"/>
    <path d="M14 25C2 24 3 10 15 13c7 2 7 9-1 12Z" fill="#8fc49a" stroke="#5f9272" stroke-width="1.5"/>
    <path d="M42 19C53 17 53 5 41 7c-7 2-8 9 1 12Z" fill="#a8d3a5" stroke="#5f9272" stroke-width="1.5"/>
    <path d="M12 39C1 40 2 27 13 29c7 1 8 8-1 10Z" fill="#6fae82" stroke="#5f9272" stroke-width="1.5"/>
    <path d="M19 14C12 4 22 1 26 12c2 6-2 9-7 2Z" fill="#b5dbac" stroke="#5f9272" stroke-width="1.5"/>
    <path d="M13 49h30l-4 27H17z" fill="#d98e70" stroke="#9c624e" stroke-width="2"/>
    <path d="M10 46h36v9H10z" fill="#e6a17e" stroke="#9c624e" stroke-width="2"/>
    <path d="M20 58h16" stroke="#efb18e" stroke-width="2" stroke-linecap="round"/>
  </symbol>`,
  teddy: `<symbol id="art-teddy" viewBox="0 0 56 64">
    <ellipse cx="28" cy="60" rx="22" ry="3" fill="#6c5960" opacity=".14"/>
    <circle cx="13" cy="14" r="9" fill="#c58e62" stroke="#80573f" stroke-width="2"/><circle cx="43" cy="14" r="9" fill="#c58e62" stroke="#80573f" stroke-width="2"/>
    <circle cx="13" cy="14" r="4" fill="#efc39d"/><circle cx="43" cy="14" r="4" fill="#efc39d"/>
    <ellipse cx="28" cy="24" rx="18" ry="17" fill="#d5a276" stroke="#80573f" stroke-width="2"/>
    <ellipse cx="28" cy="29" rx="10" ry="8" fill="#f2c99f"/>
    <circle cx="21" cy="21" r="2" fill="#4c4540"/><circle cx="35" cy="21" r="2" fill="#4c4540"/>
    <path d="M25 27h6l-3 3z" fill="#80573f"/><path d="M28 30v3M28 33q-4 4-7 0M28 33q4 4 7 0" fill="none" stroke="#80573f" stroke-width="1.5" stroke-linecap="round"/>
    <ellipse cx="28" cy="47" rx="15" ry="14" fill="#c58e62" stroke="#80573f" stroke-width="2"/>
    <ellipse cx="28" cy="48" rx="9" ry="10" fill="#efc39d"/>
    <circle cx="10" cy="45" r="7" fill="#d5a276" stroke="#80573f" stroke-width="2"/><circle cx="46" cy="45" r="7" fill="#d5a276" stroke="#80573f" stroke-width="2"/>
    <path d="M18 58v4M38 58v4" stroke="#80573f" stroke-width="5" stroke-linecap="round"/>
    <path d="M20 39h16" stroke="#e88da5" stroke-width="4" stroke-linecap="round"/>
  </symbol>`,
  rug: `<symbol id="art-rug" viewBox="0 0 130 54">
    <ellipse cx="65" cy="29" rx="62" ry="23" fill="#b98c9f" opacity=".25"/>
    <ellipse cx="65" cy="25" rx="61" ry="22" fill="#e7b7c5" stroke="#b9829a" stroke-width="2"/>
    <ellipse cx="65" cy="25" rx="49" ry="15" fill="none" stroke="#f9dce3" stroke-width="3" stroke-dasharray="5 4"/>
    <ellipse cx="65" cy="25" rx="30" ry="9" fill="#d99fb3"/>
    <path d="M8 17 2 13M8 25H1M8 33 2 37M122 17l6-4M122 25h7M122 33l6 4" stroke="#b9829a" stroke-width="2" stroke-linecap="round"/>
  </symbol>`,
  window: `<symbol id="art-window" viewBox="0 0 100 86">
    <rect x="5" y="4" width="90" height="76" rx="3" fill="#f7f1df" stroke="#9b7c62" stroke-width="3"/>
    <rect x="12" y="11" width="76" height="58" fill="#bfe5ef" stroke="#9b7c62" stroke-width="2"/>
    <path d="M50 11v58M12 40h76" stroke="#f7f1df" stroke-width="5"/>
    <path d="M20 27c5-8 14-5 15 2 8-5 16 0 15 7H18c-5-2-4-7 2-9Z" fill="#fff" opacity=".85"/>
    <path d="M61 22c4-6 11-4 12 2 6-3 12 1 11 6H59c-4-2-3-6 2-8Z" fill="#fff" opacity=".75"/>
    <path d="M12 69h76l7 10H5z" fill="#d5a276" stroke="#9b7c62" stroke-width="2"/>
    <path d="M4 5C0 25 2 52 8 66M96 5c4 20 2 47-4 61" fill="none" stroke="#e88da5" stroke-width="6" stroke-linecap="round"/>
    <path d="M4 5h92" stroke="#9b7c62" stroke-width="3"/>
  </symbol>`,
  'minimi-1': `<symbol id="art-minimi-1" viewBox="0 0 44 64">
    <ellipse cx="22" cy="61" rx="16" ry="2.5" fill="#6c5960" opacity=".16"/>
    <path d="M12 38h20l5 21H7z" fill="#e88da5" stroke="#a96078" stroke-width="1.5"/>
    <path d="M15 57v5M29 57v5" stroke="#6c5960" stroke-width="4" stroke-linecap="round"/>
    <circle cx="22" cy="23" r="15" fill="#f7d4b8" stroke="#c99378" stroke-width="1.5"/>
    <path d="M7 24C3 8 14 3 23 5c12-1 18 9 14 23l-5-9c-8 5-14 4-20 1z" fill="#6b5548"/>
    <path d="M8 19q14-12 28 0" fill="none" stroke="#e88da5" stroke-width="4"/>
    <circle cx="16" cy="24" r="1.7" fill="#4c4540"/><circle cx="28" cy="24" r="1.7" fill="#4c4540"/>
    <path d="M18 31q4 4 8 0" fill="none" stroke="#c77f72" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="12" cy="29" r="2.5" fill="#f2a6a6" opacity=".65"/><circle cx="32" cy="29" r="2.5" fill="#f2a6a6" opacity=".65"/>
    <path d="M12 41 5 51M32 41l7 10" stroke="#f7d4b8" stroke-width="5" stroke-linecap="round"/>
    <path d="M17 39h10" stroke="#fff0f3" stroke-width="2"/>
  </symbol>`,
  'minimi-2': `<symbol id="art-minimi-2" viewBox="0 0 44 64">
    <ellipse cx="22" cy="61" rx="16" ry="2.5" fill="#6c5960" opacity=".16"/>
    <path d="M11 38h22l4 21H7z" fill="#79a9c4" stroke="#4f7892" stroke-width="1.5"/>
    <path d="M15 57v5M29 57v5" stroke="#4c4540" stroke-width="4" stroke-linecap="round"/>
    <circle cx="22" cy="23" r="15" fill="#f2c9a9" stroke="#bd8d71" stroke-width="1.5"/>
    <path d="M7 22 5 10l8 3L17 3l6 6L29 2l4 8 8-2-3 14z" fill="#3f4654"/>
    <circle cx="16" cy="24" r="1.7" fill="#4c4540"/><circle cx="28" cy="24" r="1.7" fill="#4c4540"/>
    <path d="M18 31q4 3 8 0" fill="none" stroke="#b87567" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M14 39v12M30 39v12" stroke="#d9edf2" stroke-width="3"/>
    <rect x="15" y="44" width="14" height="10" rx="2" fill="#a9d0dc" stroke="#4f7892"/>
    <path d="M12 41 5 51M32 41l7 10" stroke="#f2c9a9" stroke-width="5" stroke-linecap="round"/>
  </symbol>`,
  'minimi-3': `<symbol id="art-minimi-3" viewBox="0 0 44 64">
    <ellipse cx="22" cy="61" rx="16" ry="2.5" fill="#6c5960" opacity=".16"/>
    <path d="M13 38h18l7 21H6z" fill="#f2c66d" stroke="#b78b45" stroke-width="1.5"/>
    <path d="M15 57v5M29 57v5" stroke="#6c5960" stroke-width="4" stroke-linecap="round"/>
    <circle cx="7" cy="25" r="7" fill="#e7bd68"/><circle cx="37" cy="25" r="7" fill="#e7bd68"/>
    <circle cx="22" cy="23" r="15" fill="#f7d4b8" stroke="#c99378" stroke-width="1.5"/>
    <path d="M7 22C5 7 16 3 23 5c10-1 17 8 14 21l-6-10c-7 5-13 4-19 1z" fill="#e7bd68"/>
    <circle cx="16" cy="24" r="1.7" fill="#4c4540"/><circle cx="28" cy="24" r="1.7" fill="#4c4540"/>
    <path d="M18 31q4 4 8 0" fill="none" stroke="#c77f72" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M12 41 5 51M32 41l7 10" stroke="#f7d4b8" stroke-width="5" stroke-linecap="round"/>
    <path d="M17 39h10l3 8H14z" fill="#fff0c7"/>
    <circle cx="7" cy="18" r="3" fill="#e88da5"/><circle cx="37" cy="18" r="3" fill="#e88da5"/>
  </symbol>`,
  'minimi-4': `<symbol id="art-minimi-4" viewBox="0 0 44 64">
    <ellipse cx="22" cy="61" rx="16" ry="2.5" fill="#6c5960" opacity=".16"/>
    <path d="M10 38h24l5 21H5z" fill="#8fc4b1" stroke="#568b78" stroke-width="1.5"/>
    <path d="M15 57v5M29 57v5" stroke="#4c4540" stroke-width="4" stroke-linecap="round"/>
    <circle cx="22" cy="23" r="15" fill="#f2c9a9" stroke="#bd8d71" stroke-width="1.5"/>
    <path d="M7 25C2 13 9 4 17 6c3-6 12-4 13 1 8 0 11 9 7 17l-5-9c-8 5-14 4-20 1z" fill="#3f4654"/>
    <circle cx="16" cy="24" r="1.7" fill="#4c4540"/><circle cx="28" cy="24" r="1.7" fill="#4c4540"/>
    <path d="M18 31q4 3 8 0" fill="none" stroke="#b87567" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M13 40q9-8 18 0l3 17H10z" fill="#a8d8c5" stroke="#568b78" stroke-width="1.5"/>
    <path d="M17 40v8M27 40v8" stroke="#e6f5ef" stroke-width="2"/>
    <path d="M12 42 5 51M32 42l7 9" stroke="#f2c9a9" stroke-width="5" stroke-linecap="round"/>
  </symbol>`,
};

export function artDefs() {
  return `<defs>${Object.values(symbols).join('')}</defs>`;
}

export function itemSvg(kind, className = '') {
  const size = itemSize(kind);
  if (!size) return '';
  return `<svg class="item-art ${className}" viewBox="0 0 ${size.w} ${size.h}" width="${size.w}" height="${size.h}" aria-hidden="true"><use href="#art-${kind}" width="${size.w}" height="${size.h}"></use></svg>`;
}
