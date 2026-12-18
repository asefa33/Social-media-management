const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAdminCompanyForm(form = {}) {
  const errors = {};
  const name = String(form.name || "").trim();

  if (!name) errors.name = "Company name is required.";
  else if (name.length < 2) errors.name = "Company name must be at least 2 characters.";
  else if (name.length > 120) errors.name = "Company name must be 120 characters or fewer.";

  const website = String(form.website || "").trim();
  if (website) {
    try {
      const parsed = new URL(website);
      if (!parsed.hostname || !["http:", "https:"].includes(parsed.protocol)) {
        errors.website = "Enter a valid website starting with http:// or https://.";
      }
    } catch {
      errors.website = "Enter a valid website starting with http:// or https://.";
    }
    if (website.length > 500) errors.website = "Website must be 500 characters or fewer.";
  }

  const contactEmail = String(form.contactEmail || "").trim();
  if (contactEmail && !EMAIL_PATTERN.test(contactEmail)) {
    errors.contactEmail = "Enter a valid contact email address.";
  } else if (contactEmail.length > 254) {
    errors.contactEmail = "Contact email must be 254 characters or fewer.";
  }

  if (String(form.industry || "").length > 120) {
    errors.industry = "Industry must be 120 characters or fewer.";
  }
  if (String(form.description || "").length > 1000) {
    errors.description = "Description must be 1000 characters or fewer.";
  }

  return errors;
}
