const express = require("express");
const router = express.Router({ mergeParams: true });
const mediaController = require("../controllers/mediaController");
const requireCompanyMembership = require("../middleware/requireCompanyMembership");
const { requireCompanyPermission } = require("../middleware/requireCompanyPermission");

// All routes require company membership
router.use(requireCompanyMembership);

// Folder routes
router.post("/", requireCompanyPermission("media.manage"), mediaController.createFolder);
router.get("/", requireCompanyPermission("media.view"), mediaController.listFolders);
router.patch("/:folderId", requireCompanyPermission("media.manage"), mediaController.updateFolder);
router.delete("/:folderId", requireCompanyPermission("media.manage"), mediaController.deleteFolder);

module.exports = router;

