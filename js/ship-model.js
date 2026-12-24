// Orthographic view of the pilot's cutter. Hardware and the six pick areas
// live in one coordinate space, including when the dock is scaled to a phone.
(function (G) {
  "use strict";

  const ports = {
    cutter: [170, 59], survey: [207, 118], cargo: [102, 204],
    power: [205, 207], hull: [65, 290], drive: [236, 277],
  };
  // Anchors sit on the edge of each fitting so a leader never covers
  // the compass needle, the drill point or the engine's illuminated throat.
  const mounts = {
    plasmaDrill: [162, 43], twinBeams: [152, 35], laserStrength: [136, 66],
    burstFire: [157, 72], autoTarget: [140, 86], overdrive: [168, 69],
    compass: [266, 106], homeNav: [197, 133], resonance: [136, 119], flashlight: [235, 146],
    tractor: [70, 204], siphon: [73, 166], hullPlating: [52, 292], phaseDrive: [32, 293],
    reserveCells: [224, 174], recharger: [215, 207], cruiseDrive: [260, 298], speed: [213, 290],
  };
  const installed = (state, name) => name === "homeNav" || name === "cruiseDrive" ?
    state.levels[name] > 0 : G.Economy.ownsAugment(state, name);
  const anchor = (state, name) => mounts[name] && installed(state, name) ? mounts[name] : null;
  let serial = 0;
  const mirror = content => content + '<g transform="translate(360 0) scale(-1 1)">' + content + '</g>';
  const repeat = (n, part) => Array.from({ length: n }, (_, i) => part(i)).join("");

  function draw(game, selectedPart, inspected) {
    // Two dock pages can coexist while the deck slides. Never resolve a
    // gradient through an outgoing page's copy of the artwork.
    const id = "skiff-" + (++serial) + "-";
    const ink = name => "url(#" + id + name + ")";
    const { state } = game, { levels } = state;
    const active = name => G.Economy.activeLevel(state, name);
    const fit = (name, body) => installed(state, name) ?
      `<g data-fitting="${name}"${inspected === name ? ' class="inspected"' : ""}>${body}</g>` : "";
    const edge = part => selectedPart === part ? "#95fff1" : "#ecad63";
    const lit = part => selectedPart === part ? "#62e6da" : "#ffb352";
    const module = (part, art) =>
      '<g data-part="' + part + '" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1">' + art + '</g>';
    const bloom = (name, x, y, rx, ry = rx) =>
      '<ellipse pointer-events="none" cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + ink(name) + '"/>';
    const finishes = {
      // Long bevels along the spars. Shorter bands across the engine barrels.
      shell: ["#ffe5af", "#db9745", "#743d1e", "#351e16"],
      strut: ["#442514", "#bb6e2a", "#ffe0a0", "#c67025", "#56301a"],
      steel: ["#120e0e", "#5e5141", "#282221", "#1a1515", "#88552c", "#19110c"],
      brass: ["#87451d", "#ffda87", "#e99332", "#ae4d11", "#55260f"],
      glass: ["#b6fffc", "#40b7b6", "#135e65", "#082325", "#080f15"],
      throat: ["#120e0b", "#914523", "#1a1512", "#0c0a0b"],
      plasma: ["#9855ef", "#eed6ff", "#ad7bf0", "#582796"],
      power: ["#fffbd6", "#ffc771", "#ed7322", "#5a2814"],
    };
    const glows = { amber: "#ff8d21", blue: "#42ffeb", violet: "#bb77ff" };
    const defs = '<defs>' +
      Object.entries(finishes).map(([name, stops]) => {
        const axis = name === "shell" || name === "glass" ? ' x2="84%" y2="100%"' : name === "throat" ? ' x2="0" y2="100%"' : "";
        const tag = name === "power" ? "radialGradient" : "linearGradient";
        return '<' + tag + ' id="' + id + name + '"' + axis + '>' +
          stops.map((color, i) => '<stop offset="' + i / (stops.length - 1) + '" stop-color="' + color + '"/>').join("") +
          '</' + tag + '>';
      }).join("") +
      Object.entries(glows).map(([name, color]) =>
        `<radialGradient id="${id + name}">
          <stop stop-color="${color}" stop-opacity=".92"/>
          <stop offset=".38" stop-color="${color}" stop-opacity=".37"/>
          <stop offset="1" stop-color="${color}" stop-opacity="0"/>
        </radialGradient>`).join("") + '</defs>';

    // A swept, notched delta matches the ship seen in flight. Insulation,
    // spar caps and removable plates step up from the shadowed lower frame.
    const fin = "M48 317L73 253 79 249 90 222 105 228 92 261 104 272 95 295Z";
    const hull = module("hull", `
      <path d="M180 32L216 95 282 245 287 250 313 318 278 305 255 290 236 295 180 267 124 295 105 290 82 305 47 318 73 250 78 245 144 95Z"
        fill="#100e0e" stroke="${edge("hull")}" stroke-width="1.6"/>
      ${mirror(`
        <path d="M180 56L150 94 81 253 106 291 180 261Z" fill="#352017" stroke="#865329"/>
        <path d="M176 114L139 144 102 217 121 243 180 204Z" fill="${ink("shell")}" stroke="#f7bb6c"/>
        <path d="M163 139L144 172 118 225 135 225 156 189Z" fill="#201813"/>
        <path d="M151 103L111 188 120 191 161 112Z" fill="#161316" stroke="#d98c40"/>
        <path d="M151 84L88 220 86 233 99 211 156 96Z" fill="${ink("shell")}" stroke="#ffca81"/>
        <path d="M140 112L123 150M117 163L107 185" stroke="#ffedbe" stroke-width="2"/>
        <path d="M147 111L138 130 132 132M127 154L116 177" stroke="#4e2f1c"/>
        <path d="M90 238L66 299 101 282 122 230 108 219Z" fill="#171410" stroke="#9b5a2a"/>
        <path d="${fin}" fill="${ink("shell")}" stroke="${edge("hull")}" stroke-width="1.6"/>
        <path d="M48 317L78 265 99 239 90 229 72 267Z" fill="#ffc77d" opacity=".54"/>
        <path d="M54 312L79 266 95 258 89 269 99 275 89 293Z" fill="#42271a" stroke="#b07742"/>
        <path d="M61 303L78 272 82 273 72 295Z" fill="#0c0e10" stroke="#7f502c"/>
        <path d="M78 275L69 293M55 313L83 298" stroke="${lit("hull")}" stroke-width="1.7"/>
        <path d="M86 275L96 278M84 279L94 282M82 283L92 286" stroke="#100d0d" stroke-width="2.5"/>
        <path d="M74 256L83 261M68 272L76 275M57 300L62 301" stroke="#683819"/>
        <path d="M89 248L95 232" stroke="#ffe2ac" stroke-width="2"/>
        <path d="M52 312L49 317 57 314" stroke="#ffedc1" stroke-width="2"/>
        ${fit("hullPlating", `
          <path d="M38 316L58 260 82 236 94 246 85 268 98 280 88 301 48 321Z" fill="${ink("steel")}" stroke="#ffd58e" stroke-width="1.8"/>
          <path d="M39 315L58 260 82 236 75 256 61 278Z" fill="${ink("shell")}" stroke="#f4b663"/>
          <path d="M47 313L65 270 80 257 77 276 88 283 81 295Z" fill="#3e342f" stroke="#df9c54"/>
          <path d="M51 306L64 276 72 270 61 298Z" fill="${ink("shell")}"/>
          <path d="M74 280L83 285M71 285L80 290M68 290L77 295" stroke="#120e0c" stroke-width="3"/>
          <path d="M43 317L62 307M68 304L86 295" stroke="#ffdd97" stroke-width="2"/>
        `)}
        ${fit("phaseDrive", `
          <path d="M44 293L65 273 62 293 35 310Z" fill="${ink("steel")}" stroke="#d39050"/>
          <path d="M21 325L36 265 49 249 46 284 34 314Z" fill="#241534" stroke="#cd94ff" stroke-width="1.7"/>
          <path d="M26 315L39 267 46 257 37 300Z" fill="${ink("plasma")}" stroke="#f7e8ff"/>
          <path d="M23 308L31 273M19 319L21 312" stroke="#ba80ff" stroke-width="2"/>
          ${bloom("violet",36,289,17,42)}
        `)}
        ${selectedPart === "hull" ? '<path d="M48 317L73 253 79 249 90 222M53 315L95 295" stroke="#88fff0" stroke-width="2.2"/>' : ""}
      `)}
      <path d="M140 206L151 249 180 265 209 249 220 206Z" fill="#130e0b" stroke="#b97436"/>
      <path d="M152 230L160 248 180 258 200 248 208 230" stroke="#d99853" stroke-width="2"/>
      <path d="M161 238H199M164 243H196M172 248H188" stroke="#745035" stroke-width="2.4"/>
      <path d="M175 259L180 262 185 259" stroke="#ffeac1" stroke-width="2"/>
    `);

    // The cargo clamps follow the slant of the wing. A larger hold adds
    // externally visible side rails and brings the spare canisters online.
    const cargo = module("cargo", mirror(`
      <g transform="translate(102 204) rotate(24)">
        <path d="M-13-38L-8-45H9L15-38V37L9 45H-9L-14 38Z" fill="#100f10" stroke="${edge("cargo")}" stroke-width="1.6"/>
        <path d="M-9-37H9V37H-9Z" fill="${ink("steel")}"/>
        ${repeat(4, i => `
          <g transform="translate(0 ${i * 17 - 25.5})">
            <path d="M-10-7H8L11-4V7H-9L-11 4V-5Z" fill="${i <= levels.cargo ? ink("brass") : ink("steel")}" stroke="#c08a51"/>
            <path d="M-8-5H7L9-3M-7 4V-1L-2-4" stroke="#ffe1a5" opacity=".67"/>
            <path d="M-6 5H8M4-2V2" stroke="#23160d" stroke-width="1.7"/>
            <path d="M-11-2V3" stroke="${lit("cargo")}" stroke-width="2.3"/>
          </g>`)}
        <path d="M-7-40H6M-7 40H6" stroke="#ffe6bc" stroke-width="2"/>
        ${levels.cargo ? '<path d="M-15-33L-19-27V23L-15 32Z" fill="#67452a" stroke="#fcc578"/><path d="M-17-22V14" stroke="#ffd08a"/>' : ""}
        ${fit("tractor", `
          <path d="M-12-6H-29L-37 4V24L-30 34H-13V23H-25V6H-12Z" fill="${ink("steel")}" stroke="#ffe0a1" stroke-width="1.6"/>
          <path d="M-24-3H-30L-34 5V23L-29 30H-23" stroke="#66dcd6" stroke-width="3"/>
          <path d="M-25 9V3H-14V9L-17 12H-22ZM-25 20V26H-14V20L-17 17H-22Z" fill="#64e7da" stroke="#caffff"/>
          ${bloom("blue",-19,14,14,21)}
        `)}
        ${fit("siphon", `
          <path d="M-12-38H-24L-43-24V-16L-25-9H-13Z" fill="#201a15" stroke="#cb8848"/>
          <path d="M-16-55L-34-40 -43-24 -44-8 -38 0 -30-22Z" fill="${ink("brass")}" stroke="#ffd494" stroke-width="1.7"/>
          <path d="M-17-47Q-36-30-38-9" stroke="#8affed" stroke-width="3"/>
          <circle cx="-26" cy="-23" r="7" fill="#083330" stroke="#c1884d" stroke-width="2"/>
          ${bloom("blue",-26,-23,13)}
          <circle cx="-26" cy="-23" r="3.6" fill="#cefff5"/>
        `)}
      </g>
    `));

    const boost = active("speed");
    const drive = module("drive", mirror(`
      <g transform="translate(124 0)">
        <path d="M-18 277V222L-6 194 4 191 15 200 22 225V267L15 280Z" fill="#151414" stroke="${edge("drive")}" stroke-width="1.5"/>
        <path d="M-15 226L-5 200 2 196 12 203 17 228V259H-15Z" fill="${ink("steel")}" stroke="#9d6438"/>
        <path d="M-11 222L-4 205H6L11 222 5 228H-6Z" fill="${ink("shell")}" stroke="#ffb557"/>
        <path d="M-6 218L0 209 6 218M-6 222L0 214 6 222" stroke="#341f11" stroke-width="2"/>
        ${repeat(5, i => '<path d="M-12 ' + (231 + 5 * i) + 'h24" stroke="' + (boost || i < 2 ? lit("drive") : "#a5723e") + '" stroke-width="2"/>')}
        <path d="M-16 224V256L-10 262H10L16 256V224M-16 264H16" stroke="${edge("drive")}" stroke-width="1.7"/>
        <path d="M-13 266H13L19 286 13 292H-13L-19 286Z" fill="${ink("steel")}" stroke="#ffc887"/>
        <path d="M-14 271H14L17 282H-17Z" fill="${ink("throat")}" stroke="#9e5929"/>
        <path d="M-16 284H16L12 292H-12Z" fill="#012c31" stroke="#52a7a7"/>
        <path d="M-11 276V283M-5 276V282M5 276V282M11 276V283" stroke="#c17a3a" stroke-width="2"/>
        ${bloom("blue", 0, 292, 32, 22)}
        ${repeat(5, i => '<rect x="' + (-12 + 5 * i) + '" y="286" width="4" height="5" fill="#d3fff5"/>')}
        <path d="M-11 294H11" stroke="#65eadc" stroke-width="1.4"/>
        ${fit("cruiseDrive", `
          <path d="M-18 266L-24 279 -24 310 -15 320H15L24 310V279L18 266Z" fill="${ink("steel")}" stroke="#eeb866" stroke-width="1.7"/>
          <path d="M-16 279H16L20 308 -20 308Z" fill="${ink("throat")}" stroke="#80572e"/>
          <path d="M-15 286H15M-16 293H16M-17 300H17" stroke="#55d4cb" stroke-width="3"/>
          <path d="M-21 310L-16 319H16L21 310Z" fill="#84fff3" stroke="#ebfffc" stroke-width="2"/>
          ${repeat(2, i => `<g transform="scale(${i ? -1 : 1} 1)">
            <path d="M-15 231L-23 242 -26 284 -24 311 -16 305 -12 269Z" fill="${ink("brass")}" stroke="#ffdc97" stroke-width="1.5"/>
            <path d="M-18 248L-22 282 -20 298" stroke="#1b1718" stroke-width="4"/>
            <path d="M-18 249L-21 275" stroke="#97fff8" stroke-width="2.4"/>
            <path d="M-5 284V308L-9 314V293Z" fill="#a37141" stroke="#efc777"/>
          </g>`)}
          ${bloom("blue",0,318,34,25)}
          <path d="M-16 317H16M-11 323H11" stroke="#d4fffd" stroke-width="2"/>
        `)}
        ${fit("speed", `
          <path d="M24 273V250L31 239 40 242 45 254V286H24Z" fill="${ink("brass")}" stroke="#ffd69a"/>
          <path d="M27 273V253L34 245 41 253V273Z" fill="#24150c"/>
          <path d="M29 259L34 254 39 259M29 266L34 261 39 266" stroke="#ffc671" stroke-width="2"/>
          <path d="M24 274H45L48 292 44 298H25L21 292Z" fill="${ink("steel")}" stroke="#f9b867"/>
          <path d="M26 280H43M25 285H44M25 294H44" stroke="#ffd681" stroke-width="3"/>
          ${bloom("amber",34,299,21,25)}
          <path d="M26 298H43M29 303H40" stroke="#fff7c1" stroke-width="3"/>
        `)}
        ${selectedPart === "drive" ? '<path d="M-19 285L-14 267M14 267L19 285M-14 293H14" stroke="#9efff4" stroke-width="2"/>' : ""}
      </g>
    `));

    // Heat exchanger, capacitor banks, annular reactor and the lit core.
    const power = module("power", `
      ${mirror(`
        <path d="M145 158L153 143 163 151 176 173 156 186 145 182Z" fill="${ink("steel")}" stroke="#bd793a"/>
        ${repeat(4, i => '<path d="M' + (152 + i) + ' ' + (157 + i * 6) + 'l8-4" stroke="' + (levels.energyCap >= i ? lit("power") : "#805532") + '" stroke-width="3"/>')}
        <path d="M144 164L137 179V199L148 210M147 172L143 183V197L150 202" stroke="#b96b31" stroke-width="2"/>
        ${fit("reserveCells", `
          <path d="M129 161L143 146 157 157 144 204 131 202 122 185Z" fill="${ink("steel")}" stroke="#ffcc7f" stroke-width="1.5"/>
          <g transform="translate(140 174) rotate(20)">
            ${repeat(4, i => `<rect x="-8" y="${i * 9 - 16}" width="16" height="5.5" rx="1.2" fill="${ink("glass")}" stroke="#a4fff5"/>`)}
            <path d="M-3-20H3M-3 21H3" stroke="#ffe4a7" stroke-width="3"/>
          </g>
        `)}
      `)}
      <g transform="translate(180 207)">
        <path d="M-30-12L-12-30H12L30-12V12L12 30H-12L-30 12Z" fill="#171415" stroke="${edge("power")}" stroke-width="1.5"/>
        <circle r="26" stroke="${ink("strut")}" stroke-width="4" fill="#140d09"/>
        <circle r="22" stroke="${lit("power")}" stroke-width="2.5" stroke-dasharray="8.6 2.92"/>
        <circle r="18" stroke="#774627" stroke-width="2" fill="#321709"/>
        ${repeat(8, i => '<path d="M-3-18L-1-14H3L5-18M0-29V-26" transform="rotate(' + (45 * i) + ')" stroke="#e7ad6b" stroke-width="1.6"/>')}
        ${bloom("amber", 0, 0, 41)}
        <circle r="12" fill="${ink("power")}" stroke="#fff1be"/>
        <circle r="5" fill="#fffada"/>
        ${fit("recharger", `
          <circle r="31" fill="none" stroke="#093332" stroke-width="7"/>
          <circle r="31" stroke="#74f8ea" stroke-width="5" stroke-dasharray="12 4.23"/>
          <circle r="35" stroke="#edfedd" stroke-width="1"/>
          <circle r="14.5" fill="${ink("glass")}" stroke="#b6f6e8" stroke-width="1.6"/>
          <path d="M3-13L-8 1H-2L-4 12 9-3H2Z" fill="#fffdda" stroke="#fffdda"/>
          ${bloom("blue",0,0,30)}
        `)}
      </g>
    `);

    const scanner = active("veinScanner");
    const bearing = active("compass") ? game.wreckBearing?.() : null;
    // The drawing is north up. Park the needle until a wreck is heard.
    const needle = bearing == null ? 32 : 90 + bearing * 180 / Math.PI;
    const survey = module("survey", `
      <path d="M180 70L197 90 211 127 201 151 180 178 159 151 149 127 163 90Z" fill="#160e0b" stroke="${edge("survey")}" stroke-width="2"/>
      <path d="M180 80L192 97 201 129 196 147 180 162 164 147 159 129 168 97Z" fill="${ink("glass")}" stroke="#8aede1" stroke-width="1.5"/>
      <path d="M180 80L181 127 159 129 168 97Z" fill="#b8fff1" opacity=".18"/>
      <path d="M180 80L201 129 180 121Z" fill="#000e16" opacity=".55"/>
      <path d="M160 131L180 124 200 131 180 159Z" fill="#021a20" opacity=".65"/>
      <path d="M168 102L162 127 165 138M173 94L171 101" stroke="#d6ffff" stroke-width="1.7"/>
      <path d="M159 129L180 122 201 129M170 97L180 94 191 97M166 133L180 156 194 133" stroke="#74dfd6" stroke-opacity=".64"/>
      ${mirror(`
        <path d="M156 99L160 108 153 131 155 140 145 133 143 124Z" fill="${ink("steel")}" stroke="${edge("survey")}"/>
        <circle cx="153" cy="118" r="5.5" fill="#081717" stroke="#bda06f"/>
        ${bloom("blue", 153, 118, 11)}
        <circle cx="153" cy="118" r="2.4" fill="#c7fff6"/>
        ${repeat(scanner, i => '<path d="M' + (147 - i * 3) + ' 115l4-10" stroke="#7bf6ea" stroke-width="1.8"/>')}
        ${fit("flashlight", `
          <path d="M125 148L132 132 144 137 143 154 133 163 124 158Z" fill="${ink("steel")}" stroke="#e3a762"/>
          <path d="M129 143L139 118 149 122 140 147Z" fill="#ffe7a4" opacity=".19" pointer-events="none"/>
          <circle cx="134" cy="147" r="7" fill="#ffc34c" stroke="#fff1ad" stroke-width="2"/>
          ${bloom("amber",135,144,22)}
          <circle cx="134" cy="146" r="5" fill="#fffef3"/>
        `)}
      `)}
      ${fit("homeNav", `
        <path d="M162 134L180 109 198 134 180 128Z" fill="#0a3037" stroke="#88fff1" stroke-width="1.6"/>
        <path d="M180 114L193 131 180 124 167 131Z" fill="#fff8d1"/>
        <path d="M172 137L180 133 188 137M175 142L180 139 185 142" stroke="#66e7da" stroke-width="2.5"/>
      `)}
      ${fit("compass", `
        <path d="M202 116L228 98 243 117 219 132 208 129Z" fill="${ink("steel")}" stroke="#ffda8c" stroke-width="2"/>
        <path d="M214 115L233 104 235 117 216 126Z" fill="${ink("shell")}"/>
        <path d="M211 114L218 125M215 111L222 122" stroke="#3d291b" stroke-width="2"/>
        <path d="M221 127L234 137 241 124" fill="${ink("steel")}" stroke="#eebb75" stroke-width="1.5"/>
        <g transform="translate(245 106)">
          <circle r="22" fill="${ink("shell")}" stroke="#ffe0a2" stroke-width="1.4"/>
          <circle r="19" fill="#091b20" stroke="#493121" stroke-width="2"/>
          ${repeat(12,i => `<path d="M0-18v${i % 3 ? 2.5 : 5}" transform="rotate(${30*i})" stroke="${i % 3 ? "#76c8c0" : "#ffe5a1"}" stroke-width="2"/>`)}
          <circle r="10" stroke="#4d8b87" stroke-width="1"/>
          ${bloom("blue",0,0,16)}
          <g class="wreck-needle" transform="rotate(${needle})">
            <path d="M0-17L-5 0 0 3 5 0Z" fill="#ff7740" stroke="#ffd4a0"/>
            <path d="M0 17L-5 0 0-2 5 0Z" fill="#b5fff7" stroke="#ccfffc"/>
            <circle r="3" fill="#172324" stroke="#fff9bd"/>
          </g>
          <path d="M-5-22L0-27 5-22" fill="#ffd486" stroke="#ffdd9d"/>
          <path d="M-12-19L-15-22 -23-13 -19-10M12 19L15 22 23 13 19 10" fill="${ink("steel")}" stroke="#dc9c54"/>
          ${bearing != null ? '<circle r="23" stroke="#95ffeb" stroke-width="2.5" stroke-dasharray="2 4"/>' : ""}
        </g>
      `)}
      ${fit("resonance", `
        <path d="M152 118L130 100 112 110 119 123 143 130Z" fill="${ink("brass")}" stroke="#e1b46e"/>
        <g transform="translate(116 107) rotate(-24)">
          <path d="M-16-17L-20 4 -8 20H8L20 4 16-17 11-16 12 3 6 10H-6L-12 3 -11-16Z" fill="${ink("steel")}" stroke="#ffd991" stroke-width="1.5"/>
          <path d="M-14-19L-16 3 -9 12M14-19L16 3 9 12" stroke="#d29aff" stroke-width="3"/>
          ${bloom("violet",0,-5,21,30)}
          <path d="M0-25L7-6 0 7 -7-6Z" fill="${ink("plasma")}" stroke="#ffecff" stroke-width="1.5"/>
        </g>
      `)}
    `);

    const drill = active("plasmaDrill"), amp = active("laserStrength");
    const beam = drill ? "#edc7ff" : "#ffedb1";
    const cutter = module("cutter", `
      <path d="M173 32H187L201 83 194 103 180 84 166 103 159 83Z" fill="#171011" stroke="${edge("cutter")}" stroke-width="1.8"/>
      ${mirror(`
        <path d="M168 50L173 44V77L164 96 160 81Z" fill="${ink("shell")}" stroke="#ffce84"/>
        <path d="M169 62L167 80 164 84" stroke="#3c2115" stroke-width="2.3"/>
        ${repeat(3, i => '<path d="M' + (166 - 1.4 * i) + ' ' + (59 + 6 * i) + 'l6 2" stroke="' + (levels.laserPower > i ? beam : "#623915") + '" stroke-width="2"/>')}
      `)}
      <path d="M173 35H187V78L180 85 173 78Z" fill="${ink(drill ? "plasma" : "brass")}" stroke="${beam}"/>
      <path d="M177 43H183V72L180 77 177 72Z" fill="#241623" stroke="#3b2418"/>
      <path d="M180 47V68" stroke="${beam}" stroke-width="${amp ? 4 : 2}" ${active("burstFire") ? 'stroke-dasharray="4 4"' : ""}/>
      <path d="M172 36H188V43H172Z" fill="${ink("steel")}" stroke="${edge("cutter")}"/>
      ${!drill && !active("twinBeams") ? `<path d="M175 36V26L177 21H183L185 26V36Z" fill="${ink("steel")}" stroke="${beam}"/>
        <path d="M176 29H184M176 32H184" stroke="#100d0a" stroke-width="1.8"/>
        ${bloom("amber",180,23,15,20)}<path d="M177 21H183V25H177Z" fill="#fff8db"/>` : ""}
      ${fit("laserStrength", mirror(`
        <path d="M156 49L144 49 133 69 139 79 158 76 169 67Z" fill="${ink("steel")}" stroke="#ffd08b" stroke-width="1.5"/>
        <path d="M147 52L137 69 146 73 157 52Z" fill="${ink("brass")}"/>
        <path d="M150 55L142 69M147 72L153 72" stroke="#ffedaf" stroke-width="2"/>
      `))}
      ${fit("plasmaDrill", `
        ${mirror(`
          <path d="M170 71L160 54 158 41 167 18 172 40 177 58Z" fill="${ink("steel")}" stroke="#d6abff" stroke-width="1.6"/>
          <path d="M168 63L162 44 167 27 172 49Z" fill="${ink("plasma")}" stroke="#ffe2ff"/>
          <path d="M161 50L158 40 163 27" stroke="#b776ff" stroke-width="2"/>
        `)}
        ${bloom("violet",180,33,34,42)}
        <path d="M180 4L192 34 188 50H172L168 34Z" fill="${ink("plasma")}" stroke="#f5dfff" stroke-width="1.7"/>
        <path d="M180 8L184 31 180 43 175 32Z" fill="#faf6ff"/>
        <path d="M170 34L188 26M172 42L191 34M174 49L188 43" stroke="#6730ae" stroke-width="3.5"/>
        <path d="M170 35L188 27M172 43L191 35M174 50L188 44" stroke="#fcdbff" stroke-width="1.4"/>
        <path d="M169 50H191L188 58H172Z" fill="${ink("steel")}" stroke="#c591ff" stroke-width="1.5"/>
        <path d="M173 54H187" stroke="#fce0ff" stroke-width="2"/>
      `)}
      ${fit("twinBeams", mirror(`
        <path d="M164 61L152 51V30H168V54Z" fill="${ink("steel")}" stroke="#f0b45e" stroke-width="1.5"/>
        <path d="M154 34V19L157 14H163L166 19V34Z" fill="${ink(drill ? "plasma" : "brass")}" stroke="${beam}"/>
        <path d="M155 26H165M155 30H165M155 37H165M155 41H165" stroke="#241614" stroke-width="2"/>
        ${bloom(drill ? "violet" : "amber",160,16,15,20)}
        <path d="M156 18H164" stroke="#fffcf3" stroke-width="4"/>
      `))}
      ${fit("overdrive", `
        <circle cx="180" cy="69" r="12" fill="${ink("steel")}" stroke="#ffb660" stroke-width="1.5"/>
        <circle cx="180" cy="69" r="9" fill="#913e22" stroke="#ffe573" stroke-dasharray="6 3.42" stroke-width="2"/>
        ${bloom("amber",180,69,21)}
        <path d="M180 62L186 69 180 76 174 69Z" fill="#fff2a2"/>
      `)}
      ${fit("autoTarget", mirror(`
        <path d="M152 75L164 85 155 98 140 95 137 83Z" fill="${ink("steel")}" stroke="#ebc78f"/>
        <circle cx="150" cy="86" r="8" fill="#091e21" stroke="#85ffdf" stroke-width="1.8"/>
        <path d="M150 76V96M140 86H160" stroke="#86e6de"/>
        <circle cx="150" cy="86" r="3.5" fill="#e7fff2"/>
      `))}
      ${fit("burstFire", mirror(`
        <path d="M162 55L171 63 168 81 155 74Z" fill="#281918" stroke="#d29450"/>
        <path d="M162 60L168 64M160 65L167 69M159 70L166 74" stroke="#ffcf6a" stroke-width="3"/>
      `))}
      ${selectedPart === "cutter" ? '<path d="M161 78L172 38M199 78L188 38" stroke="#8effef" stroke-width="2"/>' : ""}
    `);

    return defs + hull + cargo + drive + power + survey + cutter;
  }

  G.ShipModel = { draw, ports, anchor };
})(window.G);
