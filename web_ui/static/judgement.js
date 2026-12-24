/* Shared by Execution and the self-contained Test Log. Only these constants become SVG. */
(() => {
  'use strict';

  // The offline renderer embeds this factory without its enclosing scope.
  function createJudgement() {
    const definitions = [
      ['Passed', 'PASS', 3, 'M4.5 12.5l5 5L20 6.5'],
      ['C-PASS', 'C-PASS', 2.35, 'M12 2L21 5.5V11C21 16.4 17 20 12 22C7 20 3 16.4 3 11V5.5Z M7.8 11.5l2.9 2.9 5.6-5.7'],
      ['Failed', 'FAIL', 2.5, 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9l6 6m0-6-6 6'],
      ['Block', 'Block', 2.45, 'M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8z M7.5 12h9'],
      ['Error', 'Error', 2.35, 'M10.4 4.1q1.6-2.8 3.2 0l8 14q1.2 2.4-1.7 2.4H4.1q-2.9 0-1.7-2.4z M12 9v4.5m0 3.5v.1']
    ];
    const aliases = new Map();
    const order = definitions.map(([key, label, weight, path]) => {
      const item = Object.freeze({key, label, code:label.toUpperCase(), weight, path});
      aliases.set(key.toUpperCase(), item);
      aliases.set(item.code, item);
      return item;
    });
    aliases.set('CP', aliases.get('C-PASS'));
    aliases.set('BLOCKED', aliases.get('BLOCK'));
    const lookup = value => typeof value === 'string' && aliases.get(value.toUpperCase()) || null;

    function icon(value, standalone = false) {
      const item = lookup(value);
      if (!item) return '';
      const semantics = standalone ? `role="img" aria-label="${item.label}" data-bmc-verdict="${item.code}"` : 'aria-hidden="true"';
      return `<svg class="bmc-glyph" ${semantics} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${item.weight}" stroke-linecap="round" stroke-linejoin="round"><path d="${item.path}"/></svg>`;
    }

    // Lifecycle states and unrecognised text stay plain, including on a reused node.
    function paint(node, value) {
      const item = lookup(value);
      node.classList.toggle('bmc-verdict', Boolean(item));
      if (!item) {
        delete node.dataset.bmcVerdict;
        node.textContent = value ?? '';
        return;
      }
      node.dataset.bmcVerdict = item.code;
      node.innerHTML = icon(item.code);
      node.append(item.label);
    }
    return Object.freeze({order:Object.freeze(order), lookup, icon, paint});
  }

  const palette = `
[data-bmc-verdict="PASS"]{--j-text:#00683c;--j-fill:#e0f5e9;--j-wash:#f2faf5;--j-icon:#007845}
[data-bmc-verdict="C-PASS"]{--j-text:#004da8;--j-fill:#dceeff;--j-wash:#eff7ff;--j-icon:#0064c8}
[data-bmc-verdict="FAIL"]{--j-text:#b3132a;--j-fill:#ffdee3;--j-wash:#fff0f1;--j-icon:#ce1b32}
[data-bmc-verdict="BLOCK"]{--j-text:#374c63;--j-fill:#e1e8f0;--j-wash:#f0f4f8;--j-icon:#44566a}
[data-bmc-verdict="ERROR"]{--j-text:#735100;--j-fill:#ffefad;--j-wash:#fff9dc;--j-icon:#a77000}
`;
  const dark = `
[data-bmc-verdict]{--j-inverse:#142537;--j-surface:#192d42}
[data-bmc-verdict="PASS"]{--j-text:#a2f3bf;--j-fill:#143f31;--j-wash:#19332c;--j-icon:#63e7a3}
[data-bmc-verdict="C-PASS"]{--j-text:#b3dcff;--j-fill:#123e6c;--j-wash:#172f4c;--j-icon:#77beff}
[data-bmc-verdict="FAIL"]{--j-text:#ffb7bd;--j-fill:#572131;--j-wash:#44262f;--j-icon:#ff8996}
[data-bmc-verdict="BLOCK"]{--j-text:#dfebf7;--j-fill:#34485f;--j-wash:#24384c;--j-icon:#b9cade}
[data-bmc-verdict="ERROR"]{--j-text:#ffeb94;--j-fill:#463916;--j-wash:#37311c;--j-icon:#ffda52}
`;
  // The workbench selects its own theme. Only a standalone log follows the OS.
  const styles = palette + dark.replaceAll('[data-bmc-verdict', ':root[data-theme=dark] [data-bmc-verdict') + `
.bmc-glyph{width:17px;height:17px;flex:none;vertical-align:middle;pointer-events:none}
.bmc-glyph[role=img],.bmc-verdict .bmc-glyph{color:var(--j-icon)}
.bmc-verdict[data-bmc-verdict]{display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;font:700 12px/1.3 "Segoe UI",sans-serif;letter-spacing:.02em;background:var(--j-fill);color:var(--j-text);padding:4px 9px;border-radius:4px;vertical-align:middle;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--j-icon) 23%,transparent)}
.bmc-verdict .bmc-glyph{width:16px;height:16px}
button.bmc-verdict[data-bmc-verdict]{box-sizing:border-box;height:32px;min-width:108px;gap:7px;padding:5px 11px;font-size:13px;font-weight:600;cursor:pointer;background:var(--j-surface,#fff);border:1px solid var(--j-icon);border-radius:5px;box-shadow:0 1px 2px #15304712}
button.bmc-verdict .bmc-glyph{width:17px;height:17px}
button.bmc-verdict:enabled:is(:hover,:active,[aria-pressed=true]){background:var(--j-text);border-color:var(--j-text);color:var(--j-inverse,#fff)}
button.bmc-verdict:is(:hover,:active,[aria-pressed=true],:disabled) .bmc-glyph{color:currentColor}
button.bmc-verdict:enabled[aria-pressed=true]{outline:1px solid currentColor;outline-offset:-4px;box-shadow:none}
button.bmc-verdict:enabled:active{box-shadow:inset 0 2px 3px #0004}
button.bmc-verdict:enabled:focus-visible{outline:2px dashed currentColor;outline-offset:-4px}
button.bmc-verdict[data-bmc-verdict]:disabled{cursor:not-allowed;color:var(--muted,#53697c);background:var(--layer,#edf1f6);border-color:var(--line,#d3e0eb);box-shadow:none;opacity:.65}
`;
  const offlineStyles = styles + '@media(prefers-color-scheme:dark){' + dark + '}';
  window.BmcJudgement = Object.freeze({...createJudgement(), styles, offlineStyles, createJudgement});
})();
