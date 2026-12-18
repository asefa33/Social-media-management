const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateAdminCompanyForm } = require("../lib/adminCompanyValidation.mjs");

const readProjectFile = (relativePath) =>
  fs.readFileSync(path.join(__dirname, relativePath), "utf8");

test("admin create form submits once and uses the existing admin company endpoint", () => {
  const page = readProjectFile("../app/admin/companies/page.js");
  const client = readProjectFile("../lib/adminCompany.js");

  assert.match(page, /onSubmit=\{editingCompany \? handleUpdateCompany : handleCreateCompany\}/);
  assert.match(page, /if \(createSubmissionInFlight\.current\) return/);
  assert.match(page, /disabled=\{creating\}/);
  assert.match(page, /setFieldErrors\(validationErrors\)/);
  assert.match(page, /createRequestId: createRequestId\.current/);
  assert.match(client, /adminRequest\("\/admin\/companies",\s*\{\s*method: "POST"/);
});

test("successful creation resets and closes the form, refreshes the list, and errors preserve the input", () => {
  const page = readProjectFile("../app/admin/companies/page.js");
  const handler = page.slice(
    page.indexOf("const handleCreateCompany"),
    page.indexOf("const handleEditCompany")
  );
  const success = handler.slice(handler.indexOf("await createAdminCompany"), handler.indexOf("} catch"));
  const failure = handler.slice(handler.indexOf("} catch"));

  assert.match(success, /setForm\(initialForm\)/);
  assert.match(success, /setShowCreateForm\(false\)/);
  assert.match(success, /await loadCompanies\(1\)/);
  assert.match(failure, /setActionError\(error\.message/);
  assert.doesNotMatch(failure, /setForm\(initialForm\)/);
});

test("valid required fields pass while optional fields may remain empty", () => {
  assert.deepEqual(
    validateAdminCompanyForm({ name: "Example Media", website: "", contactEmail: "" }),
    {}
  );
});

test("invalid values receive field-specific validation without a frontend-selected owner", () => {
  const errors = validateAdminCompanyForm(
    {
      name: "X",
      website: "javascript:alert(1)",
      contactEmail: "invalid-email",
    }
  );

  assert.match(errors.name, /at least 2 characters/i);
  assert.equal(errors.owner, undefined);
  assert.match(errors.website, /valid website/i);
  assert.match(errors.contactEmail, /valid contact email/i);
});
