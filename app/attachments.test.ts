import assert from "node:assert/strict";
import { test } from "node:test";
import { attachmentError, maxSize } from "./attachments.ts";

test("validates policy attachments", () => {
  for (const name of ["policy.PDF", "brochure.docx", "policy.doc", "clauses.txt"])
    assert.equal(attachmentError({ name, size: 10 }), null);
  assert.ok(attachmentError({ name: "policy.exe", size: 10 }));
  assert.ok(attachmentError({ name: "policy.pdf", size: 0 }));
  assert.ok(attachmentError({ name: "policy.pdf", size: maxSize + 1 }));
  assert.equal(attachmentError({ name: "policy.pdf", size: maxSize }), null);
});
