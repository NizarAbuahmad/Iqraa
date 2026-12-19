import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, symlinkSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseBatchArgs, insideRepo, insideRepoReal } from "../batchArgs.ts";

const ok = (argv: string[]) => {
  const r = parseBatchArgs(argv);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.args;
};
const err = (argv: string[]) => {
  const r = parseBatchArgs(argv);
  assert.equal(r.ok, false, `expected ${argv.join(" ")} to be refused`);
  return r.ok ? "" : r.error;
};

test("defaults are a dry run, 10 per lesson, a sample of 30", () => {
  assert.deepEqual(ok([]), {
    go: false, capUsd: null, lessons: [], subject: null, count: 10, samplePath: null, sampleSize: 30, allowUnverified: false,
  });
});

test("--go without --cap is refused and the error names --cap", () => {
  assert.match(err(["--go"]), /--cap/);
  const a = ok(["--go", "--cap=2.5"]);
  assert.equal(a.go, true);
  assert.equal(a.capUsd, 2.5);
});

test("a cap must be a finite number above zero", () => {
  for (const bad of ["--cap=0", "--cap=abc", "--cap=-1", "--cap=", "--cap=Infinity", "--cap"]) err([bad]);
});

test("count is a whole number 1..20, sample size 1..200", () => {
  for (const bad of ["--count=0", "--count=21", "--count=1.5", "--count=x", "--sample-size=0", "--sample-size=201"]) err([bad]);
  assert.equal(ok(["--count=20"]).count, 20);
  assert.equal(ok(["--count=1"]).count, 1);
  assert.equal(ok(["--sample-size=200"]).sampleSize, 200);
});

test("subject is math or chem", () => {
  err(["--subject=physics"]);
  assert.equal(ok(["--subject=math"]).subject, "math");
  assert.equal(ok(["--subject=chem"]).subject, "chem");
});

test("--lesson repeats, must start kbl-, and an unknown flag is an error", () => {
  err(["--lesson=x"]);
  err(["--frobnicate"]);
  err(["--go=yes"]);
  assert.deepEqual(ok(["--lesson=kbl-a", "--lesson=kbl-b", "--lesson=kbl-a"]).lessons, ["kbl-a", "kbl-b"]);
});

test("--allow-unverified is a plain switch and takes no value", () => {
  assert.equal(ok(["--allow-unverified"]).allowUnverified, true);
  err(["--allow-unverified=yes"]);
});

test("a bare -- separator is ignored", () => {
  assert.equal(ok(["--", "--count=3"]).count, 3);
});

test("--sample takes a path", () => {
  assert.equal(ok(["--sample=/tmp/s.txt"]).samplePath, "/tmp/s.txt");
  err(["--sample="]);
});

test("insideRepo is path-relative, true for the root itself", () => {
  assert.equal(insideRepo("/r/a/x.txt", "/r"), true);
  assert.equal(insideRepo("/r", "/r"), true);
  assert.equal(insideRepo("/tmp/x", "/r"), false);
  assert.equal(insideRepo("/r/../x", "/r"), false);
  assert.equal(insideRepo("/rr/x", "/r"), false);
});

test("insideRepoReal sees through a symlinked directory and a not-yet-existing file", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "repo-"));
  const outside = mkdtempSync(path.join(os.tmpdir(), "out-"));
  try {
    mkdirSync(path.join(root, "sub"));
    symlinkSync(root, path.join(outside, "link"));
    assert.equal(insideRepoReal(path.join(outside, "link", "sub", "s.txt"), root), true);
    assert.equal(insideRepoReal(path.join(root, "sub", "s.txt"), root), true);
    assert.equal(insideRepoReal(path.join(outside, "s.txt"), root), false);
    assert.equal(insideRepoReal(path.join(outside, "missing-dir", "s.txt"), root), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});
