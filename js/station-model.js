// CORE in plan view. Each service module faces out along a spoke. The two
// lower spokes carry independent approach rails so the launch lane stays open.
(function (G) {
  "use strict";

  const ports = {
    crew: [95, 58], network: [265, 58],
    yard: [40, 180], factory: [320, 180],
    works: [95, 302], build: [265, 302],
  };
  const amber = "#ffb352", warm = "#fff0c4", teal = "#62e6da", dark = "#100d0a";
  let serial = 0;
  const repeat = (count, part) => Array.from({ length: count }, (_, i) => part(i)).join("");
  const pair = part => part + '<g transform="scale(1 -1)">' + part + '</g>';
  const lamp = (x, y, on, size = 9) =>
    `<circle cx="${x}" cy="${y}" r="${size}" fill="url(#core42-${on ? "aqua" : "fire"})"/>
     <circle cx="${x}" cy="${y}" r="1.55" fill="${on ? "#affff2" : warm}"/>`;

  const definitions = `
    <defs>
      <linearGradient id="core42-titanium" x2="0" y2="1">
        <stop stop-color="#ffe5af"/><stop offset=".12" stop-color="#c69259"/>
        <stop offset=".36" stop-color="#88552c"/><stop offset=".75" stop-color="#473322"/>
        <stop offset="1" stop-color="#211710"/>
      </linearGradient>
      <linearGradient id="core42-plate" x2=".65" y2="1">
        <stop stop-color="#db9745"/><stop offset=".16" stop-color="#a8632b"/>
        <stop offset=".49" stop-color="#5c3b28"/><stop offset=".5" stop-color="#3c2b22"/>
        <stop offset="1" stop-color="#1a1515"/>
      </linearGradient>
      <linearGradient id="core42-copper" x2="0" y2="1">
        <stop stop-color="#ffd07b"/><stop offset=".22" stop-color="#ca712c"/>
        <stop offset=".8" stop-color="#783010"/><stop offset="1" stop-color="#331609"/>
      </linearGradient>
      <radialGradient id="core42-fire">
        <stop stop-color="#ffd684"/><stop offset=".2" stop-color="#ffa11a" stop-opacity=".81"/>
        <stop offset=".5" stop-color="#ff7f00" stop-opacity=".28"/><stop offset="1" stop-color="#ff6000" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="core42-aqua">
        <stop stop-color="#d6fff7"/><stop offset=".24" stop-color="#43ebd4" stop-opacity=".75"/>
        <stop offset="1" stop-color="#1cedb5" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="core42-well">
        <stop stop-color="#140d06"/><stop offset=".65" stop-color="#070707"/>
        <stop offset=".86" stop-color="#452206"/><stop offset=".94" stop-color="#140d07"/>
        <stop offset="1" stop-color="#ffb04b"/>
      </radialGradient>
      <g id="core42-facet">
        <path d="M-56-99H56L45-76H-45Z" fill="#0c0907" stroke="#775031"/>
        <path d="M-47-103H47L41-94H-41Z" fill="url(#core42-titanium)" stroke="#ffb352"/>
        <path d="M-42-101H42M-41-96H41" stroke="#211406" stroke-width="2"/>
        <path d="M-28-101H28" stroke="${warm}" stroke-width="1.7"/>
        <path d="M-40-94H40L35-84H17L12-80H-12L-17-84H-35Z" fill="url(#core42-plate)" stroke="#97693c"/>
        <path d="M-34-93H34M-13-83H13" stroke="#d6a263"/>
        <path d="M-13-93L-16-87H16L13-93" fill="#18140e" stroke="#8b613b"/>
        <path d="M-10-90H10" stroke="${warm}" stroke-width="2" stroke-dasharray="5 2"/>
        <path d="M-32-90H-19M19-90H32" stroke="#100c09" stroke-width="4" stroke-dasharray="1.8 1.5"/>
        <path d="M-43-79H43" stroke="#743b14" stroke-width="4"/>
        <path d="M-41-79H41" stroke="#ffc76c" stroke-width="1.6"/>
        <path d="M-30-76H30" stroke="${amber}" stroke-dasharray="2 4"/>
      </g>
      <g id="core42-spoke">
        <path d="M36-9L60-13 79-21H107V21H79L60 13 36 9Z" fill="#0c0b0a" stroke="#8e6031"/>
        ${pair(`<path d="M43-7L62-10 87-19 90-14 61-5 46-3Z" fill="url(#core42-titanium)" stroke="#af7e49"/>
          <path d="M62-9L80-15" stroke="#ffae54"/>
          <path d="M58-12L65-14 67-9 60-7Z" fill="#51351d" stroke="#c9914f"/>`)}
        <path d="M49 0H92" stroke="#703411" stroke-width="3"/>
        <path d="M49 0H92" stroke="#f7a83c" stroke-width="1"/>
        <path d="M75-9L85-18H108V18H85L75 9Z" fill="url(#core42-plate)" stroke="#ae7f48"/>
        <path d="M77-7L85-14V14L77 7Z" fill="#130e0a" stroke="#50361f"/>
        <path d="M82-5V5" stroke="currentColor" stroke-width="2"/>
        <path d="M90-22H104V22H90Z" fill="url(#core42-titanium)" stroke="#b9894e"/>
        <path d="M93-17V17M97-17V17M101-17V17" stroke="#23180e" stroke-width="2"/>
      </g>
      <g id="core42-grip">
        <path d="M103-17L109-27H142L149-20 145-15H110Z" fill="url(#core42-titanium)" stroke="#c79555"/>
        <path d="M111-25H140L145-20" stroke="#ffe2a9"/>
        <path d="M117-20H137" stroke="#150f0a" stroke-width="5"/>
        <path d="M118-20H135" stroke="currentColor" stroke-width="2.4" stroke-dasharray="4 2"/>
        <circle cx="111" cy="-21" r="1.8" fill="#16110f" stroke="#e9ac5c"/>
      </g>
    </defs>`;

  // The lit track sits inside the angular outer casing. The broken rings
  // retain the open silhouette of the small charging pad seen during flight.
  const frame = `
    <g pointer-events="none">
      <path d="M-36 62.4A72 72 0 1 1 36 62.4" stroke="#40220e" stroke-width="6"/>
      <path d="M-36 62.4A72 72 0 1 1 36 62.4" stroke="#d08132" stroke-width="1.25"/>
      <path d="M-32 55.4A64 64 0 1 1 32 55.4" stroke="#b78347" stroke-dasharray="1 5.7" stroke-width="3"/>
      ${repeat(5, i => `<use href="#core42-facet" transform="rotate(${(i - 2) * 60})"/>`)}
      ${[-1, 1].map(side => `<g transform="scale(${side} 1)">
        <path d="M75 84L54 108H39L33 114V138" stroke="#281b12" stroke-width="7"/>
        <path d="M75 84L54 108H39L33 114V138" stroke="#c78137" stroke-width="1.6"/>
        <path d="M52 70L31 92V103H26V87L43 65Z" fill="url(#core42-plate)" stroke="#946338"/>
        <path d="M42 70L28 88V103" stroke="#ffc974"/>
        <path d="M28 112V151" stroke="#ffb74e" stroke-width="3" stroke-dasharray="4 8"/>
      </g>`).join("")}
    </g>`;

  const hub = `
    <g pointer-events="none">
      <circle r="51" fill="#090908" stroke="#d28a42"/>
      <circle r="48" stroke="#64401e" stroke-width="4" stroke-dasharray="16 9.13" stroke-dashoffset="8"/>
      <circle r="47" stroke="#ffd196" stroke-width="1.3" stroke-dasharray="12 12.61" stroke-dashoffset="6"/>
      <circle r="41" fill="url(#core42-well)" stroke="#1c120d" stroke-width="3"/>
      ${repeat(6, i => `<g transform="rotate(${i * 60})">
        <path d="M-10-53H10L13-48 7-39H-7L-13-48Z" fill="url(#core42-titanium)" stroke="#b58b57"/>
        <path d="M-9-51H9L6-46H-6Z" fill="#241509"/>
        <path d="M-6-49H6" stroke="#ffc475" stroke-width="2"/>
      </g>`)}
      <circle r="34" stroke="#ff9029" stroke-width="5" stroke-dasharray="2 2.45"/>
      <circle r="34.5" stroke="#ffbe6f" stroke-width="2.4" stroke-dasharray="2 2.52"/>
      <circle r="28" stroke="#874312" stroke-width="3"/>
      <circle r="27" stroke="#fff6d3" stroke-width="1.8"/>
      <circle r="25" stroke="#ffbe40" stroke-width="1.5"/>
      <circle r="20" stroke="#96551e" stroke-dasharray="11 10" stroke-width="1.3"/>
      <circle r="27" fill="url(#core42-fire)"/>
      <path d="M-4-4H4V4H-4Z" fill="${warm}"/>
    </g>`;

  // Two independent, recessed berths. The recovered survey bot has the
  // same shoulder blocks and headlamp as its much smaller flight sprite.
  function crew(rescued) {
    return `<path d="M113-24H149L155-18V18L149 24H113Z" fill="url(#core42-plate)" stroke="#ca975f"/>
      ${[-12, 12].map(y => `<g transform="translate(136 ${y})">
        <rect x="-18" y="-9.5" width="34" height="19" rx="2" fill="#0a0b0b" stroke="#a3743f"/>
        <path d="M-13-6H14M-13 6H14" stroke="#5e442a" stroke-dasharray="2 2"/>
        <path d="M-18-5H-12V5H-18" fill="#d28430"/>
        ${y < 0 && rescued ? `<path d="M-9-6H8L12-3V3L8 6H-9Z" fill="#123835" stroke="${teal}" stroke-width="1.5"/>
          <path d="M-5-8H3M-5 8H3" stroke="${teal}" stroke-width="2.5"/>
          <path d="M5-3V3" stroke="${warm}" stroke-width="3"/>
          ${lamp(5, 0, true)}` : '<path d="M7-4V4M10-4V4" stroke="#8b6232"/>'}
      </g>`).join("")}
      <path d="M110 0H154" stroke="#ffce80" stroke-width="1.3"/>`;
  }

  function network(count, rescued) {
    return `<circle cx="127" r="21" fill="url(#core42-titanium)" stroke="#fed183"/>
      <circle cx="127" r="17" fill="${dark}" stroke="#7a4721"/>
      <path d="M128-17Q113 0 128 17L147 0Z" fill="url(#core42-plate)" stroke="#cf9046"/>
      <path d="M128-17Q112 0 128 17M133-19Q118 0 133 19" stroke="currentColor" stroke-width="1.6"/>
      <path d="M121 0H150" stroke="${warm}" stroke-width="1.6"/>
      <path d="M146-11Q154 0 146 11M151-15Q162 0 151 15" stroke="currentColor" stroke-width="1.2"/>
      ${lamp(146, 0, rescued, 12)}
      ${repeat(4, i => `<rect x="109" y="${i * 7 - 12}" width="3" height="4" fill="${i < count ? teal : "#694125"}"/>`)}`;
  }

  function yard(built) {
    return `<path d="M102-11L113-27H146L152-21V-19H119L111-9V9L119 19H152V21L146 27H113L102 11Z" fill="url(#core42-titanium)" stroke="#ad7e45"/>
      ${pair(`<path d="M115-27H146L151-22V-20H119Z" fill="url(#core42-copper)" stroke="#f2aa5a"/>
        <path d="M127-23H146" stroke="${warm}" stroke-width="2" stroke-dasharray="3 2"/>
        <path d="M119-15H155" stroke="#88653f" stroke-width="2"/>`)}
      <path d="M108 0H151" stroke="#865223" stroke-dasharray="2 3"/>
      ${built ? `<path d="M132-14L148 0 132 14 116 0Z" fill="#0f312c" stroke="${teal}"/>
        <path d="M125 9L132-10 139 9 132 6Z" fill="#614023" stroke="${warm}" stroke-width="1.3"/>
        ${lamp(132, 6, true)}` : '<path d="M132-12L145 0 132 12 119 0Z" stroke="#bf8644" stroke-dasharray="3 3"/>'}`;
  }

  function factory(count) {
    return `<circle cx="132" r="23" fill="url(#core42-titanium)" stroke="#d89844"/>
      <circle cx="132" r="19" fill="${dark}" stroke="#3a2417" stroke-width="2"/>
      <circle cx="132" r="16" stroke="#cd8d41" stroke-dasharray="2 2.19" stroke-width="3.8"/>
      ${count ? `<circle cx="132" r="11" fill="url(#core42-plate)" stroke="${teal}"/>
        ${repeat(4, i => `<path d="M127-17H137L135-8H129Z" transform="rotate(${i * 90} 132 0)" fill="#b06c32" stroke="#f5c27b"/>`)}
        ${lamp(132, 0, true, 14)}
        <path d="M130-2H134V2H130Z" fill="#f1ffd8"/>` :
        '<circle cx="132" r="8" stroke="#9c6c33" stroke-dasharray="3 3.28"/>'}
      ${repeat(Math.min(count, 4), i => `<circle cx="107" cy="${i * 6 - 9}" r="1.8" fill="${teal}"/>`)}`;
  }

  function works(bots) {
    return `<path d="M111-18H153V18H111Z" fill="#100e0d" stroke="#bd874e"/>
      ${repeat(3, i => `<g transform="translate(${118 + i * 14} 0)">
        <path d="M-6-17V17M6-17V17" stroke="#986531" stroke-width="1.8"/>
        <path d="M0-14V14" stroke="#87603a" stroke-dasharray="2 2" stroke-width="6"/>
        ${i < bots ? `<path d="M-5-10H5V6L0 11-5 6Z" fill="#163530" stroke="${teal}"/>
          <path d="M-3-4H3" stroke="${warm}" stroke-width="2.5"/>
          ${lamp(0, 6, true, 6)}` : ""}
      </g>`)}
      <path d="M110-20H154M110 20H154" stroke="#f3a348" stroke-width="3"/>`;
  }

  function build() {
    return `<path d="M109-16H153V16H109Z" fill="#15110d" stroke="#b98a59"/>
      ${pair(`<path d="M111-14L120-6 130-14 140-6 150-14" stroke="#a77d4a" stroke-width="2"/>
        <path d="M111-15H155V-10H146V-5H111Z" fill="url(#core42-plate)" stroke="#d2873f" fill-opacity=".55"/>
        <path d="M112-15H156" stroke="#ffbd62" stroke-width="2"/>`)}
      <path d="M110 0H149" stroke="#f1d8aa" stroke-width="2"/>
      <path d="M131-10H141V10H131Z" fill="url(#core42-copper)" stroke="#f6ad54"/>
      <path d="M133-8L139-4M133-2L139 2M133 4L139 8" stroke="#281509" stroke-width="2"/>
      <path d="M152-10H156V10H152" stroke="#ffe0ac" stroke-width="2.5"/>`;
  }

  function draw(game, selectedPart) {
    const m = game.mission || {}, factories = game.factories || [];
    const online = m.outposts?.length || (m.outpost ? 1 : 0);
    const bots = factories.reduce((total, f) => total + (f.bots?.length || 0), 0);
    function module(id, angle, active, inside) {
      const chosen = id === selectedPart;
      const light = chosen || active ? teal : amber;
      const rim = chosen ? "#95fff1" : active ? "#408e82" : "#bb7836";
      const socket = "M99-16L111-30H145L156-19V19L145 30H111L99 16Z";
      return `<g data-part="${id}" transform="rotate(${angle})" color="${light}">
        <use href="#core42-spoke"/>
        ${chosen ? `<path d="${socket}" stroke="${light}" stroke-width="9" opacity=".15"/>
          <path d="${socket}" stroke="${light}" stroke-width="4" opacity=".55"/>` : ""}
        <path d="${socket}" fill="#120f0b" stroke="${rim}" stroke-width="${chosen ? 1.8 : 1}"/>
        ${pair('<use href="#core42-grip"/>')}
        ${inside}
        ${chosen ? lamp(90, 0, true, 14) : ""}
        <path d="${socket}" fill="${chosen ? "#62e6da" : "transparent"}" fill-opacity=".12"/>
      </g>`;
    }
    // A slide may keep the previous page in the DOM alongside this one.
    const prefix = "station-" + (++serial) + "-";
    return `<g fill="none" stroke-width=".9" stroke-linejoin="round" transform="translate(180 180)">
      ${definitions}${frame}
      ${module("crew", -120, m.rescued, crew(m.rescued))}
      ${module("network", -60, online > 0, network(online, m.rescued))}
      ${module("yard", 180, !!game.shipyard, yard(!!game.shipyard))}
      ${module("factory", 0, factories.length > 0, factory(factories.length))}
      ${module("works", 120, bots > 0, works(bots))}
      ${module("build", 60, false, build())}
      ${hub}
    </g>`.replaceAll("core42-", prefix);
  }

  G.StationModel = { draw, ports };
})(window.G);
