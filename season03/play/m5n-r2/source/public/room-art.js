const dimensions = {
  bed: [120, 80], sofa: [110, 70], desk: [110, 65], chair: [54, 70],
  bookshelf: [80, 110], tv: [90, 70], computer: [90, 85], lamp: [50, 100],
  plant: [60, 80], teddy: [60, 70], rug: [140, 60], window: [100, 90],
  'minimi-1': [44, 64], 'minimi-2': [44, 64], 'minimi-3': [44, 64], 'minimi-4': [44, 64],
};

const drawings = {
  bed: `
    <rect x="5" y="17" width="110" height="58" rx="7" fill="#a96f52" stroke="#634b50" stroke-width="2"/>
    <rect x="8" y="8" width="13" height="65" rx="4" fill="#c58b63" stroke="#634b50" stroke-width="2"/>
    <rect x="15" y="22" width="96" height="42" rx="10" fill="#fff7e8" stroke="#634b50" stroke-width="2"/>
    <rect x="20" y="25" width="28" height="18" rx="7" fill="#fff" stroke="#d6bda9" stroke-width="1.5"/>
    <path d="M52 23h55a5 5 0 0 1 5 5v29H52z" fill="#ef9eb3" stroke="#8f5f70" stroke-width="1.5"/>
    <path d="M58 29v21m12-21v21m12-21v21m12-21v21" stroke="#f8c5d2" stroke-width="3"/>
    <path d="M13 67v9m99-9v9" stroke="#634b50" stroke-width="4" stroke-linecap="round"/>`,
  sofa: `
    <rect x="12" y="8" width="86" height="42" rx="15" fill="#8eb9b0" stroke="#485f62" stroke-width="2"/>
    <rect x="7" y="31" width="96" height="29" rx="10" fill="#a9d0c5" stroke="#485f62" stroke-width="2"/>
    <rect x="3" y="25" width="17" height="37" rx="7" fill="#79a69f" stroke="#485f62" stroke-width="2"/>
    <rect x="90" y="25" width="17" height="37" rx="7" fill="#79a69f" stroke="#485f62" stroke-width="2"/>
    <path d="M34 18v18m42-18v18M30 49h50" fill="none" stroke="#628d87" stroke-width="2"/>
    <rect x="39" y="14" width="32" height="20" rx="7" fill="#f4c9a8" stroke="#8c6c62" stroke-width="1.5" transform="rotate(-7 55 24)"/>
    <path d="M16 62v5m78-5v5" stroke="#485f62" stroke-width="4" stroke-linecap="round"/>`,
  desk: `
    <rect x="4" y="12" width="102" height="13" rx="4" fill="#c88d62" stroke="#634b50" stroke-width="2"/>
    <path d="M13 25v34m84-34v34" stroke="#805b4e" stroke-width="6"/>
    <rect x="65" y="27" width="35" height="28" rx="3" fill="#b77c58" stroke="#634b50" stroke-width="2"/>
    <path d="M72 36h21m-21 10h21" stroke="#f0c49d" stroke-width="2"/>
    <circle cx="88" cy="36" r="1.5" fill="#634b50"/><circle cx="88" cy="46" r="1.5" fill="#634b50"/>
    <rect x="22" y="5" width="28" height="7" rx="2" fill="#8eb9b0" stroke="#485f62" stroke-width="1.5"/>
    <path d="M25 3h20" stroke="#e9a8ba" stroke-width="3" stroke-linecap="round"/>`,
  chair: `
    <rect x="10" y="4" width="34" height="35" rx="9" fill="#e5a2b5" stroke="#714f60" stroke-width="2"/>
    <rect x="7" y="34" width="40" height="15" rx="5" fill="#f0b7c7" stroke="#714f60" stroke-width="2"/>
    <path d="M13 49v17m28-17v17M10 29V14m34 15V14" stroke="#714f60" stroke-width="4" stroke-linecap="round"/>
    <circle cx="27" cy="20" r="5" fill="#f8d5df"/>`,
  bookshelf: `
    <rect x="4" y="3" width="72" height="103" rx="4" fill="#b77c58" stroke="#5e4850" stroke-width="2"/>
    <rect x="10" y="10" width="60" height="88" fill="#f1d3ae" stroke="#5e4850" stroke-width="1.5"/>
    <path d="M10 39h60M10 69h60" stroke="#805b4e" stroke-width="4"/>
    <path d="M15 14v20h7V14zm9 0v20h8V14zm10 2v18h6V16z" fill="#e88fa8" stroke="#714f60" stroke-width="1"/>
    <path d="M46 14v20h7V14zm9 3v17h7V17z" fill="#79a69f" stroke="#485f62" stroke-width="1"/>
    <path d="M15 44v20h8V44zm10 0v20h6V44zm8 3v17h8V47z" fill="#8ca7cf" stroke="#485f62" stroke-width="1"/>
    <path d="M47 44v20h8V44zm10 0v20h7V44z" fill="#efb36f" stroke="#805b4e" stroke-width="1"/>
    <circle cx="23" cy="82" r="7" fill="#f4c9a8" stroke="#805b4e" stroke-width="1.5"/>
    <path d="M39 88V75h20v13z" fill="#e88fa8" stroke="#714f60" stroke-width="1.5"/>`,
  tv: `
    <path d="M35 12L25 2m30 10L65 2" stroke="#5d5865" stroke-width="3" stroke-linecap="round"/>
    <rect x="9" y="10" width="72" height="45" rx="8" fill="#78828f" stroke="#454654" stroke-width="2"/>
    <rect x="16" y="16" width="51" height="32" rx="5" fill="#bfe3e1" stroke="#454654" stroke-width="2"/>
    <path d="M20 39l13-12 10 8 9-11 12 15" fill="#8eb9b0"/>
    <circle cx="75" cy="23" r="3" fill="#f4c9a8"/><circle cx="75" cy="34" r="3" fill="#e88fa8"/>
    <path d="M19 55v8m52-8v8" stroke="#454654" stroke-width="4"/>
    <rect x="4" y="60" width="82" height="8" rx="3" fill="#c88d62" stroke="#634b50" stroke-width="2"/>`,
  computer: `
    <rect x="8" y="4" width="74" height="49" rx="7" fill="#e7e0d5" stroke="#56545f" stroke-width="2"/>
    <rect x="15" y="11" width="60" height="34" rx="3" fill="#91b9cf" stroke="#56545f" stroke-width="2"/>
    <path d="M20 17h28M20 23h39M20 29h22" stroke="#d9f1ed" stroke-width="3" stroke-linecap="round"/>
    <circle cx="66" cy="42" r="2" fill="#e88fa8"/>
    <path d="M45 53v9m-13 0h26" stroke="#56545f" stroke-width="4" stroke-linecap="round"/>
    <rect x="17" y="64" width="57" height="15" rx="4" fill="#d5ced0" stroke="#56545f" stroke-width="2"/>
    <path d="M23 69h43m-40 5h37" stroke="#8b8790" stroke-width="2" stroke-dasharray="3 2"/>
    <rect x="78" y="55" width="10" height="25" rx="2" fill="#b9b4bd" stroke="#56545f" stroke-width="1.5"/>`,
  lamp: `
    <path d="M25 35v51" stroke="#756376" stroke-width="4"/>
    <ellipse cx="25" cy="91" rx="18" ry="6" fill="#9b83a0" stroke="#59505f" stroke-width="2"/>
    <path d="M10 35L17 7h16l7 28z" fill="#f6d58e" stroke="#806b62" stroke-width="2"/>
    <path d="M17 7h16M12 29h26" stroke="#fff0bd" stroke-width="3"/>
    <circle cx="25" cy="37" r="4" fill="#fff4c7"/>
    <path d="M8 43l-5 7m39-7 5 7M25 45v9" stroke="#f6d58e" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  plant: `
    <path d="M30 52V25m0 17L17 27m13 25 15-20" stroke="#4f7d62" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="18" cy="23" rx="11" ry="7" fill="#79aa79" stroke="#416653" stroke-width="1.5" transform="rotate(28 18 23)"/>
    <ellipse cx="43" cy="28" rx="12" ry="7" fill="#8dbc88" stroke="#416653" stroke-width="1.5" transform="rotate(-28 43 28)"/>
    <ellipse cx="29" cy="15" rx="8" ry="12" fill="#9ac893" stroke="#416653" stroke-width="1.5"/>
    <ellipse cx="17" cy="39" rx="10" ry="6" fill="#6f9f72" stroke="#416653" stroke-width="1.5" transform="rotate(25 17 39)"/>
    <path d="M15 51h30l-5 25H20z" fill="#df9277" stroke="#714f50" stroke-width="2"/>
    <rect x="12" y="48" width="36" height="9" rx="3" fill="#eda88c" stroke="#714f50" stroke-width="2"/>
    <path d="M22 62h16" stroke="#f4b49b" stroke-width="2"/>`,
  teddy: `
    <circle cx="15" cy="15" r="10" fill="#c88f68" stroke="#684f4b" stroke-width="2"/>
    <circle cx="45" cy="15" r="10" fill="#c88f68" stroke="#684f4b" stroke-width="2"/>
    <circle cx="15" cy="15" r="5" fill="#edbd96"/><circle cx="45" cy="15" r="5" fill="#edbd96"/>
    <circle cx="30" cy="24" r="18" fill="#d9a47b" stroke="#684f4b" stroke-width="2"/>
    <circle cx="23" cy="21" r="2" fill="#453c42"/><circle cx="37" cy="21" r="2" fill="#453c42"/>
    <ellipse cx="30" cy="29" rx="8" ry="6" fill="#f2cba7"/>
    <circle cx="30" cy="26" r="2.5" fill="#584248"/>
    <path d="M30 29v3m-5-1q5 5 10 0" fill="none" stroke="#584248" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M18 39q12-8 24 0l5 24H13z" fill="#d9a47b" stroke="#684f4b" stroke-width="2"/>
    <path d="M16 43L5 54m39-11 11 11" stroke="#c88f68" stroke-width="9" stroke-linecap="round"/>
    <path d="M20 62v6m20-6v6" stroke="#c88f68" stroke-width="10" stroke-linecap="round"/>
    <path d="M30 39v22" stroke="#e88fa8" stroke-width="6"/>
    <circle cx="30" cy="43" r="2" fill="#fff0d5"/><circle cx="30" cy="51" r="2" fill="#fff0d5"/>`,
  rug: `
    <ellipse cx="70" cy="30" rx="66" ry="26" fill="#d99aaa" stroke="#79586a" stroke-width="2"/>
    <ellipse cx="70" cy="30" rx="53" ry="18" fill="#f1c2cd" stroke="#fff0dc" stroke-width="3" stroke-dasharray="5 4"/>
    <ellipse cx="70" cy="30" rx="30" ry="10" fill="#e8a9b9" stroke="#fff0dc" stroke-width="2"/>
    <path d="M8 23l-6-4m8 12-7 2m123-10 6-4m-8 12 7 2" stroke="#79586a" stroke-width="2" stroke-linecap="round"/>`,
  window: `
    <rect x="4" y="4" width="92" height="82" rx="4" fill="#f7e5c7" stroke="#66566a" stroke-width="2"/>
    <rect x="12" y="12" width="76" height="64" fill="#a9d6e5" stroke="#66566a" stroke-width="2"/>
    <circle cx="70" cy="26" r="10" fill="#fff0ae"/>
    <path d="M13 60q15-18 29 0 15-23 42 1v15H13z" fill="#9bc6a0"/>
    <path d="M50 12v64M12 44h76" stroke="#f7e5c7" stroke-width="5"/>
    <path d="M3 4q12 23 3 45L3 94m94-90q-12 23-3 45l3 45" fill="#e9a8ba" stroke="#805b70" stroke-width="2"/>
    <path d="M0 96h100" stroke="#66566a" stroke-width="5" stroke-linecap="round"/>`,
};

function minimiDrawing(index) {
  const colors = [
    { hair: '#6e463f', shirt: '#e88fa8', pants: '#75829b', extra: '<path d="M10 12q12-12 24 0" fill="#f2a2b7" stroke="#714f60" stroke-width="2"/><circle cx="34" cy="11" r="4" fill="#f7c8d4"/>' },
    { hair: '#3f526c', shirt: '#e9bd67', pants: '#596b85', extra: '<path d="M7 18l5-15 7 9 7-13 7 13 7-9 5 15" fill="#3f526c" stroke="#303c52" stroke-width="2"/>' },
    { hair: '#3d3845', shirt: '#83ad91', pants: '#6f5b72', extra: '<circle cx="7" cy="19" r="7" fill="#3d3845"/><circle cx="37" cy="19" r="7" fill="#3d3845"/><path d="M7 25v22m30-22v22" stroke="#3d3845" stroke-width="6"/>' },
    { hair: '#9a5d3f', shirt: '#7fa6c5', pants: '#596f8c', extra: '<path d="M9 13q13-13 26 0v6H9z" fill="#df8b55" stroke="#714f50" stroke-width="2"/><path d="M31 18h12" stroke="#714f50" stroke-width="4" stroke-linecap="round"/>' },
  ];
  const c = colors[(index - 1) % colors.length];
  return `
    ${c.extra}
    <ellipse cx="22" cy="19" rx="15" ry="16" fill="${c.hair}" stroke="#4f414c" stroke-width="2"/>
    <ellipse cx="22" cy="22" rx="11" ry="12" fill="#f6d2b5"/>
    <circle cx="18" cy="21" r="1.7" fill="#493e47"/><circle cx="26" cy="21" r="1.7" fill="#493e47"/>
    <path d="M19 27q3 3 6 0" fill="none" stroke="#b57670" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="14" cy="26" r="2.5" fill="#f1aaa9" opacity=".65"/><circle cx="30" cy="26" r="2.5" fill="#f1aaa9" opacity=".65"/>
    <path d="M12 36q10-6 20 0l4 21H8z" fill="${c.shirt}" stroke="#5c4c58" stroke-width="2"/>
    <path d="M11 39L4 51m29-12 7 12" stroke="#f6d2b5" stroke-width="6" stroke-linecap="round"/>
    <path d="M13 57v6m18-6v6" stroke="${c.pants}" stroke-width="7" stroke-linecap="round"/>
    <path d="M17 36v8m10-8v8" stroke="#fff4df" stroke-width="2" opacity=".8"/>`;
}

for (let index = 1; index <= 4; index += 1) {
  drawings[`minimi-${index}`] = minimiDrawing(index);
}

export function kindSvg(kind) {
  const size = dimensions[kind];
  if (!size || !drawings[kind]) return '';
  return `<svg viewBox="0 0 ${size[0]} ${size[1]}" width="100%" height="100%" aria-hidden="true" focusable="false">${drawings[kind]}</svg>`;
}
