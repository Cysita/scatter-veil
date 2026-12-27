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

  return [
    { name: "Shared trail", csv: trail },
    { name: "Four rows", csv: () => "X,Y,Group\n1,1,A\n1,1,B\n2,2,A\n3,3,B" },
    { name: "Near misses", csv: () => "X,Y,Group\n0,0,A\n50,50,A\n51.25,50,B\n100,100,B" },
    { name: "Hidden middle", csv: () => "X,Y,Group\n1,1,A\n1,1,B\n1,1,A" },
    { name: "No overlap", csv: () => "X,Y,Group\n1,2,A\n2,3,B\n3,1,A\n4,2,B" }
  ];
})();
if (typeof module !== "undefined") module.exports = Examples;
