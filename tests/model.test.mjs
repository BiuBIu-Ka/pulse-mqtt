import test from "node:test";
import assert from "node:assert/strict";
import { clean, initial, fresh } from "../src/model.ts";
test("connections have independent IDs, subscriptions and drafts", () => {
  const a = initial(),
    b = initial();
  a.draft.body = "abc";
  a.subs.push({ topic: "#", qos: 0 });
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.client, b.client);
  assert.equal(b.draft.body, "");
  assert.deepEqual(b.subs, []);
});
test("publish validates payloads, QoS and topic", () => {
  const m = { ...fresh(), topic: "dev/one", body: "{}" };
  for (const change of [
    { topic: "#" },
    { topic: "dev/+" },
    { body: "{" },
    { qos: 3 },
    { body: "F", format: "HEX" },
  ])
    assert.throws(() => clean({ ...m, ...change }));
  assert.deepEqual(clean({ ...m, name: "example", target: "other" }), m);
  assert.equal(clean({ ...m, format: "HEX", body: "01 ff" }).body, "01 ff");
});

import { mergeHistory } from "../src/model.ts";
test("only consecutive identical packets merge across batches", () => {
  const row = (body, time) => ({
    id: "a",
    dir: "发",
    time,
    msg: { ...fresh(), body, topic: "demo" },
  });
  const a = row("A", 1),
    b = row("B", 3);
  const first = mergeHistory([], [a, row("A", 2)]);
  const rows = mergeHistory(first, [b, row("A", 4)]);
  assert.deepEqual(
    rows.map((p) => [p.msg.body, p.count || 1]),
    [
      ["A", 1],
      ["B", 1],
      ["A", 2],
    ],
  );
  for (const x of [
    { dir: "收" },
    { timed: true },
    { id: "b" },
    { msg: { ...a.msg, qos: 2 } },
    { msg: { ...a.msg, retain: true } },
  ])
    assert.equal(mergeHistory(first, [{ ...a, ...x }]).length, 2);
  assert.equal(mergeHistory(first, [a], true).length, 2);
  assert.equal(mergeHistory(first, [{ ...a, timed: false }])[0].count, 3);
  assert.equal(
    mergeHistory(
      [],
      [
        { ...a, timed: true },
        { ...a, timed: true },
      ],
    )[0].count,
    2,
  );
  assert.equal(
    clean({ ...a.msg, format: "Text", label: "draft" }).label,
    undefined,
  );
  assert.equal(mergeHistory([], Array(100000).fill(a))[0].count, 100000);
  assert.equal(
    mergeHistory(
      [],
      Array.from({ length: 10000 }, (_, i) => row(String(i), i)),
    ).length,
    1000,
  );
});
