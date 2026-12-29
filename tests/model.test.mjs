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
