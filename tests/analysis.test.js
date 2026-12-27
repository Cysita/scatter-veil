const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const v = require("../analysis.js");
const examples = require("../examples.js");

const data = csv => v.prepare(v.parseCSV(csv), [0,1,2]);
const example = index => data(examples[index].csv());
const fromLines = lines => data(["X,Y,Group", ...lines].join("\n"));
const sum = values => values.reduce((a,b) => a+b, 0);

test("CSV handles BOM, quoted commas, escaped quotes, newlines, blanks and CRLF", () => {
  const t = v.parseCSV('\ufeffX,Y,Group,Note\r\n\r\n.2,+3e1," A,B ","a""b\nc"\r\n2e-1,30,B,');
  assert.deepEqual(t.rows[0], [".2","+3e1"," A,B ",'a"b\nc']);
  assert.deepEqual(v.suggest(t), [0,1,2]);
  const d = v.prepare(t, [0,1,2]);
  assert.equal(d.sites.length, 1);
  assert.deepEqual(d.labels, ["A,B","B"]);
  assert.equal(d.records[1].row, 2);
});

test("abort malformed files, ambiguous headers, oversized inputs and invalid mappings", () => {
  for (const text of ['x,y,z\n1,2,"a', 'x,y,z\n1,2,"a"b', 'x,y,z\n1,2,a"b',
    'x,y,z\n1,2', 'x,y,z\n1,2,3,4', 'x,y,z\n', 'x,x,z\n1,2,3', 'x,,z\n1,2,3',
    'x;y;z\n1;2;3', 'x,y,z\n1,2,\0', 'x,y,z\n' + '1,2,3\n'.repeat(12001)])
    assert.throws(() => v.parseCSV(text));
  assert.throws(() => v.prepare(example(1).table, [0,0,2]), /separate/);
  assert.throws(() => fromLines(["A,B,x"]), /No usable/);
  assert.throws(() => fromLines(Array.from({length:9},(_,i) => "2,2,"+i)), /8 groups/);
  assert.throws(() => fromLines(["10000000,0,A","10000001,0,A"]), /offset/);
});

test("invalid fields never become zero, skipped rows retain their source record number", () => {
  const d = fromLines([",2,a", "1,Infinity,b", "3,4,  ", "0x12,2,b", "1e-999,2,c", "-0,2,b","0,2,a"]);
  assert.deepEqual(d.skipped.map(s=>s.fields), [["X"],["Y"],["group"],["X"],["X"]]);
  assert.deepEqual(d.records.map(r=>r.row), [6,7]);
  assert.equal(d.counts.positions, 1);
  assert.equal(d.sites[0].px, v.WIDTH/2);
  assert.equal(d.sites[0].py, v.HEIGHT/2);
});

test("unsafe integer timestamps and distinct decimals that collide in binary64 are blocked", () => {
  assert.throws(() => fromLines(["1700000000000000000,1,A","1700000000000000001,1,B"]), /safe integer/);
  assert.throws(() => fromLines(["1,-9.007199254740992e15,A"]), /Y at row 1/);
  assert.throws(() => fromLines(["1,0.1,A","2,0.100000000000000001,B"]), /Y loses precision/);
  assert.throws(() => fromLines(["1.20000000000000001,1,A","1.2,1,B"]), /X loses precision/);
  const equivalent = fromLines(["+12e-1,1,A","1.200,1,B",".012e2,1,C"]);
  assert.equal(equivalent.counts.positions,1);
  assert.equal(v.report(equivalent, v.measure(equivalent,12)).records[1].sourceX,"1.200");
  const offset = fromLines(["0,1,A","1,1,B"]);
  assert.equal(offset.counts.positions,2);
  assert.equal(v.measure(offset,12).changed,0);
});

test("four rows give three disjoint disks and one exact switch", () => {
  const d = example(1);
  assert.deepEqual(d.counts, {rows:4,positions:3,repeated:1,mixed:1,flips:1});
  for (const k of [4,8]) {
    const r = v.measure(d,12,k), one = r.footprints[0];
    assert.equal(r.union, 3*one);
    assert.equal(r.changed, one);
    assert.equal(r.shared, one);
    assert.deepEqual([...r.file], [0,one,one,one]);
    assert.deepEqual([...r.reverse], [one,0,one,one]);
    assert.equal(r.groups[0].file.hidden, 1);
    assert.equal(r.groups[1].reverse.hidden, 1);
    assert.equal(r.groups[1].file.visible / r.union, 2/3);
  }
});

test("no overlap and same-group stacks distinguish row visibility from a color change", () => {
  const clear = v.measure(example(4),24);
  assert.equal(clear.shared,0);
  assert.deepEqual(clear.file,clear.footprints);
  assert.deepEqual(clear.reverse,clear.footprints);
  const one = v.measure(fromLines(["1,1,A","1,1,A"]),12);
  assert.equal(one.shared,0);
  assert.equal(one.changed,0);
  assert.equal(one.groups[0].file.hidden,1);
  assert.equal(one.groups[0].file.clear,1);
});

test("A, B, A hides B under both orders, but putting B last exposes it", () => {
  const d = example(3), r = v.measure(d,8);
  assert.equal(d.counts.mixed,1);
  assert.equal(d.counts.flips,0);
  assert.equal(r.changed,0);
  assert.equal(r.shared,r.union);
  assert.equal(r.groups[1].file.visible + r.groups[1].reverse.visible, 0);
  const shuffled = v.measure(fromLines(["1,1,A","1,1,A","1,1,B"]),8);
  assert.equal(shuffled.union,r.union);
  assert.equal(shuffled.changed,r.union);
});

test("opposite switches can cancel in the totals", () => {
  const d = fromLines(["0,0,A","0,0,B","1,1,B","1,1,A"]);
  const r = v.measure(d,12);
  assert.equal(r.changed,r.union);
  assert.equal(r.groups[1].file.visible,r.groups[1].reverse.visible);
  assert.equal(d.counts.flips,2);
});

test("two distinct circles with centers one radius apart match the continuous lens area", () => {
  const d = example(2);
  assert.equal(d.counts.repeated,0);
  const distance = d.sites[2].px - d.sites[1].px;
  assert.ok(Math.abs(distance-6) < 1e-12);
  assert.equal(v.intersects(d.sites[1],d.sites[2],6),false);
  assert.equal(v.intersects(d.sites[1],d.sites[2],7),true);
  const radius = 6;
  const lens = 2 * radius**2 * Math.acos(distance/(2*radius))
    - distance/2 * Math.sqrt(4*radius**2-distance**2);
  for (const k of [4,8]) {
    const r = v.measure(d,12,k);
    assert.equal(r.groups[0].file.partial,1);
    assert.equal(r.groups[1].reverse.partial,1);
    assert.ok(Math.abs(r.changed / k**2 - lens) / lens < .015);
    assert.equal(r.changed,r.shared);
  }
  assert.equal(v.measure(d,6).changed,0);
  assert.equal(v.measure(d,2).changed,0);
});

// Independent sparse oracle: test each candidate center by squared Euclidean distance.
// It stores the full stack so no span painting or event array is shared with measure().
function oracle(d, diameter, k) {
  const pixels = new Map(), footprint = d.records.map(() => 0);
  const file = footprint.slice(), reverse = footprint.slice();
  d.records.forEach((row,i) => {
    const {px,py} = d.sites[row.site], radius = diameter/2;
    for (let x = Math.floor((px-radius)*k); x < (px+radius)*k; x++)
      for (let y = Math.floor((py-radius)*k); y < (py+radius)*k; y++) {
        if (((x+.5)/k-px)**2 + ((y+.5)/k-py)**2 > radius**2) continue;
        const key = x + "," + y;
        if (!pixels.has(key)) pixels.set(key,[]);
        pixels.get(key).push(i);
        footprint[i]++;
      }
  });
  let shared = 0, changed = 0;
  for (const stack of pixels.values()) {
    file[stack.at(-1)]++;
    reverse[stack[0]]++;
    const groups = stack.map(i=>d.records[i].g);
    if (new Set(groups).size > 1) shared++;
    if (groups[0] !== groups.at(-1)) changed++;
  }
  return { union:pixels.size, changed, shared, footprint, file, reverse, pixels };
}

// All permutations are feasible rendering orders. Score them using the independent
// sample stacks above, with no use of the scanline code or its group counters.
function* permutations(ids) {
  if (!ids.length) yield [];
  for (const id of ids)
    for (const rest of permutations(ids.filter(i => i !== id))) yield [id, ...rest];
}

test("group endpoints match every row permutation on exact, partial and triple overlaps", () => {
  for (const d of [example(3), example(2), example(4), fromLines(["1,1,A","1,1,A"]),
    fromLines(["0,0,A","1,1,A","1,1,B","1.7,1,C","100,100,B"]),
    fromLines(["0,0,A","0,0,B","10,10,B","10,10,A"])]) {
    for (const k of [4,8]) {
      const base = v.measure(d,8,k), ref = oracle(d,8,k);
      const ids = d.records.map((_,i) => i);
      const low = d.labels.map(() => ref.union), high = d.labels.map(() => 0);
      const areas = order => {
        const rank = order.map((_,i) => order.indexOf(i));
        const visible = ids.map(() => 0);
        for (const stack of ref.pixels.values())
          visible[stack.reduce((a,b) => rank[a] > rank[b] ? a : b)]++;
        return visible;
      };
      for (const order of permutations(ids)) {
        const visible = areas(order);
        d.labels.forEach((label,g) => {
          const n = sum(visible.filter((_,i) => d.records[i].g === g));
          low[g] = Math.min(n,low[g]);
          high[g] = Math.max(n,high[g]);
        });
      }
      assert.equal(sum(low),base.union-base.shared);
      base.groups.forEach((group,g) => {
        assert.deepEqual([group.minAreaSamples,group.maxAreaSamples],[low[g],high[g]]);
        const preview = v.measure(d,8,k,g);
        assert.equal(preview.groups[g].file.visible,low[g]);
        assert.equal(preview.groups[g].reverse.visible,high[g]);
        assert.equal(preview.changed,high[g]-low[g]);
        for (const mode of ["file","reverse"]) {
          const selected = ids.filter(i => d.records[i].g === g), rest = ids.filter(i => !selected.includes(i));
          const order = mode === "file" ? selected.concat(rest) : rest.concat(selected);
          assert.deepEqual(preview.order[mode],order);
          assert.deepEqual([...preview[mode]],areas(order));
          for (const site of d.sites)
            assert.equal(preview.tops[mode][site.index],order.filter(id => site.ids.includes(id)).at(-1));
        }
      });
    }
  }
});

test("hidden orange has half the rows and reappears only when the order changes beyond reversal", () => {
  const d = data(examples.find(e => e.id === "hidden-orange").csv());
  assert.deepEqual(d.labels,["Blue","Orange"]);
  assert.equal(v.colors[1],"#f6872e");
  assert.deepEqual(d.counts,{rows:720,positions:240,repeated:120,mixed:120,flips:0});
  for (const k of [4,8]) {
    const r = v.measure(d,12,k), preview = v.measure(d,12,k,1);
    assert.equal(r.groups[1].rows,360);
    assert.equal(r.groups[1].file.hidden,360);
    assert.equal(r.groups[1].reverse.hidden,360);
    assert.equal(r.changed,0);
    assert.equal(preview.groups[1].reverse.visible,r.shared);
    assert.equal((100*r.shared/r.union).toFixed(1),"51.4");
    assert.equal(preview.groups[1].reverse.hidden,240);
  }
});

test("mixed triple overlaps and fractional centers agree with the independent oracle", () => {
  const d = fromLines(["0,0,A","21.21,4.5,B","21.9,6,C","21.21,4.5,A","22.1,5.1,A","100,100,B"]);
  for (const [diameter,k] of [[2,4],[7,8],[24,4]]) {
    const r = v.measure(d,diameter,k), ref = oracle(d,diameter,k);
    for (const field of ["shared","union","changed"]) assert.equal(r[field],ref[field]);
    assert.deepEqual([...r.footprints],ref.footprint);
    assert.deepEqual([...r.file],ref.file);
    assert.deepEqual([...r.reverse],ref.reverse);
    const bins = [0,0,0];
    r.mask.forEach((n,i)=>bins[i%3]+=n);
    assert.deepEqual(bins,[ref.changed,ref.shared-ref.changed,ref.union-ref.shared]);
  }
});

test("reversing the input swaps visibility vectors without changing geometry, palette or union", () => {
  const d = example(0);
  const backwards = v.prepare({ headers:d.table.headers, rows:d.table.rows.slice().reverse() }, [0,1,2]);
  const a = v.measure(d,12), b = v.measure(backwards,12);
  assert.deepEqual(d.labels,backwards.labels);
  assert.deepEqual(d.counts,backwards.counts);
  assert.deepEqual(a.file,b.reverse.reverse());
  assert.deepEqual(a.reverse,b.file.reverse());
  assert.equal(a.union,b.union);
  assert.equal(a.changed,b.changed);
  assert.equal(a.union,sum(a.file));
  assert.equal(a.union,sum(a.reverse));
  assert.equal(d.counts.rows,960);
  assert.equal(d.counts.positions,640);
  assert.equal(d.counts.flips,320);
  assert.equal((100*a.changed/a.union).toFixed(1),"66.4");
});

test("JSON reports both orderings and exclusions without unrelated fields", () => {
  const d = data("X,Y,G,PRIVATE\n2,1,b,SECRET\n2,1,a,SECRET\n,3,c,SECRET");
  const out = JSON.parse(JSON.stringify(v.report(d,v.measure(d,12))));
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE|SECRET/);
  assert.deepEqual(out.skipped,[{ row:3, fields:["X"] }]);
  assert.equal(out.positions[0].fileGroupAtSameXY,"a");
  assert.equal(out.positions[0].reverseGroupAtSameXY,"b");
  assert.equal(out.groups[0].areaShareDeltaPP,-100);
  assert.equal(out.records[0].fileStatus,"hidden");
});

test("preview JSON preserves the original report and uses source record numbers across exclusions", () => {
  const d = fromLines(["1,1,A",",0,B","1,1,B","1,1,A"]), r = v.measure(d,12);
  const original = v.report(d,r), preview = v.report(d,r,v.measure(d,12,4,1));
  const {view, ...rest} = preview;
  assert.deepEqual({...rest,view:original.view},original);
  assert.equal(original.format,"scatter-veil/1");
  assert.equal(original.groups[1].minAreaShare,0);
  assert.equal(original.groups[1].maxAreaShare,1);
  assert.deepEqual(view.drawFirst.rowOrder,[3,1,4]);
  assert.deepEqual(view.drawLast.rowOrder,[1,4,3]);
  assert.deepEqual(view.drawLast.visibleSamplesByRecord,[0,r.union,0]);
  assert.deepEqual(view.drawLast.visibleSamplesByGroup,[0,r.union]);
  assert.equal(view.changedGroupSamples,r.union);
  assert.throws(() => v.measure(d,12,4,5), /Unknown group/);
});

test("bundled CSV files match the three offline examples", () => {
  for (const id of ["shared-trail","four-rows","hidden-orange"]) {
    const item = examples.find(e => e.id === id);
    const filename = id + ".csv";
    const csv = fs.readFileSync(path.join(__dirname,"../examples",filename),"utf8");
    assert.deepEqual(v.parseCSV(csv),v.parseCSV(item.csv()));
  }
});
