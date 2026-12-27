// Original, synthetic data. Reproducible without a network request or a local server.
const Examples = (() => {
  function trail() {
    // A winding path measured by two imaginary teams. 320 copied waypoints and
    // 160 team-specific readings per team. Sorted by team to make order matter.
    let seed = 817;
    function uniform() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function point(offset) {
      const t = uniform();
      const spread = 0.6 + Math.sin(t * Math.PI) * 0.55;
      const noise = (uniform() + uniform() + uniform() + uniform() - 2) * spread;
      const y = 22 + 58 * t - 14 * Math.sin(t * Math.PI * 2) + 17 * noise + offset;
      return (t * 10).toFixed(3) + "," + y.toFixed(2);
    }
    const shared = Array.from({ length: 320 }, () => point(0));
    const lines = ["Distance (km),Elevation (m),Team,Waypoint"];
    for (const name of ["North", "South"]) {
      const extra = Array.from({ length: 160 }, () => point(name === "North" ? 8 : -8));
      [...shared, ...extra].forEach((p, i) => lines.push(p + "," + name + "," + name[0] + (i + 1)));
    }
    return lines.join("\n");
  }

  // A rising series is sandwiched between blue rows. The other series is blue
  // throughout. Each pair of positions contributes three rows of each color.
  function orange() {
    const rows = ["Time,Reading,Series"];
    let seed = 271;
    function noise() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    }
    for (let t = 1; t <= 120; t++) {
      const slope = 32 * Math.sin((t - 60) / 32);
      const up = Math.round(50 + slope + 14 * (noise() + noise() + noise()));
      const down = Math.round(50 - slope + 14 * (noise() + noise() + noise()));
      for (const name of ["Blue", "Orange", "Orange", "Orange", "Blue"])
        rows.push(t + "," + up + "," + name);
      rows.push(t + "," + (down === up ? down + 1 : down) + ",Blue");
    }
    return rows.join("\n");
  }

  return [
    { id: "shared-trail", name: "Shared trail", csv: trail },
    { id: "four-rows", name: "Four rows", csv: () => "X,Y,Group\n1,1,A\n1,1,B\n2,2,A\n3,3,B" },
    { id: "near-misses", name: "Near misses", csv: () => "X,Y,Group\n0,0,A\n50,50,A\n51.25,50,B\n100,100,B" },
    { id: "hidden-middle", name: "Hidden middle", csv: () => "X,Y,Group\n1,1,A\n1,1,B\n1,1,A" },
    { id: "no-overlap", name: "No overlap", csv: () => "X,Y,Group\n1,2,A\n2,3,B\n3,1,A\n4,2,B" },
    { id: "hidden-orange", name: "Find the orange", csv: orange }
  ];
})();
if (typeof module !== "undefined") module.exports = Examples;
