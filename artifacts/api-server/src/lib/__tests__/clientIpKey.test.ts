/**
 * What this guards: a per-IP rate limit must not be defeatable by an IPv6
 * client rotating through the 2^64 addresses its line is allocated.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { clientIpKey } from "../clientIpKey.ts";

describe("clientIpKey", () => {
  it("leaves an IPv4 address alone, so a school NAT is still one bucket", () => {
    assert.equal(clientIpKey("203.0.113.7"), "203.0.113.7");
  });

  it("treats an IPv4-mapped IPv6 address as the IPv4 address it carries", () => {
    assert.equal(clientIpKey("::ffff:203.0.113.7"), "203.0.113.7");
    assert.equal(clientIpKey("::FFFF:203.0.113.7"), "203.0.113.7");
  });

  it("puts every address in one /64 in the same bucket", () => {
    const a = clientIpKey("2001:db8:abcd:12::1");
    const b = clientIpKey("2001:db8:abcd:12:ffff:ffff:ffff:ffff");
    const c = clientIpKey("2001:0DB8:abcd:0012:1:2:3:4");
    assert.equal(a, "2001:0db8:abcd:0012/64");
    assert.equal(b, a);
    assert.equal(c, a);
  });

  it("keeps different /64s apart", () => {
    assert.notEqual(clientIpKey("2001:db8:abcd:12::1"), clientIpKey("2001:db8:abcd:13::1"));
    assert.notEqual(clientIpKey("2001:db8:abcd:12::1"), clientIpKey("2001:db9:abcd:12::1"));
  });

  it("expands `::` correctly wherever it sits", () => {
    assert.equal(clientIpKey("::1"), "0000:0000:0000:0000/64");
    assert.equal(clientIpKey("2001:db8::"), "2001:0db8:0000:0000/64");
    assert.equal(clientIpKey("2001:db8:1:2:3::9"), "2001:0db8:0001:0002/64");
    assert.equal(clientIpKey("2001::7:8"), "2001:0000:0000:0000/64");
  });

  it("drops a zone id and tolerates a missing address", () => {
    assert.equal(clientIpKey("fe80::1%eth0"), "fe80:0000:0000:0000/64");
    assert.equal(clientIpKey(undefined), "unknown");
    assert.equal(clientIpKey(""), "unknown");
  });
});
