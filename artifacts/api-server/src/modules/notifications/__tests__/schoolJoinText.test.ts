import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCHOOL_JOIN_SCREEN, schoolJoinData, schoolJoinText } from "../schoolJoinText.ts";

describe("the manager's «طلب انضمام» push", () => {
  it("names the teacher and the school", () => {
    assert.deepEqual(schoolJoinText({ teacherName: "سلمى أحمد", schoolName: "مدرسة النور" }), {
      title: "طلب انضمام إلى المدرسة",
      body: "طلب من «سلمى أحمد» للانضمام إلى مدرسة النور — بانتظار موافقتك.",
    });
  });
  it("still reads without a name", () => {
    assert.equal(schoolJoinText({ teacherName: " ", schoolName: "مدرسة النور" }).body, "طلب انضمام جديد إلى مدرسة النور — بانتظار موافقتك.");
  });
  it("clips long names", () => {
    const t = schoolJoinText({ teacherName: "س".repeat(200), schoolName: "ص".repeat(200) });
    assert.ok([...t.body].length < 120);
  });
  it("opens the manager's school screen", () => {
    assert.deepEqual(schoolJoinData("s-1"), { screen: SCHOOL_JOIN_SCREEN, schoolId: "s-1" });
    assert.equal(SCHOOL_JOIN_SCREEN, "school-join-requests");
  });
});
