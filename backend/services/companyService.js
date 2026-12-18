const mongoose = require("mongoose");
const Company = require("../models/Company");
const CompanyMember = require("../models/CompanyMember");

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const getUniqueCompanySlug = async (base) => {
  const root = slugify(base) || "company";
  let candidate = root;
  let counter = 1;

  while (await Company.exists({ slug: candidate })) {
    counter += 1;
    const suffix = `-${counter}`;
    candidate = `${root.slice(0, 60 - suffix.length)}${suffix}`;
  }

  return candidate;
};

const getUserCompanyMemberships = async (userId) => {
  if (!mongoose.isValidObjectId(userId)) {
    return [];
  }

  const memberships = await CompanyMember.find({
    userId,
    status: "active",
  })
    .populate({
      path: "companyId",
      match: { status: "active", deletedAt: null },
      select: "name slug status deletedAt",
    })
    .sort({ joinedAt: -1 })
    .lean();

  return memberships
    .map((membership) => {
      const company =
        membership.companyId && membership.companyId._id
          ? membership.companyId
          : null;

      if (!company) {
        return null;
      }

      return {
        companyId: company._id,
        name: company.name,
        slug: company.slug,
        companyStatus: company.status,
        role: membership.role,
        membershipStatus: membership.status,
        joinedAt: membership.joinedAt,
      };
    })
    .filter(Boolean);
};

module.exports = {
  slugify,
  getUniqueCompanySlug,
  getUserCompanyMemberships,
};
