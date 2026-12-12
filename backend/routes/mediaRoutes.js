const express = require("express");
const router = express.Router({ mergeParams: true });
const { upload } = require("../middleware/uploadMiddleware");
const mediaController = require("../controllers/mediaController");
const requireCompanyMembership = require("../middleware/requireCompanyMembership");
const { requireCompanyPermission } = require("../middleware/requireCompanyPermission");

// All routes require company membership
router.use(requireCompanyMembership);

// Media file routes
router.post("/", requireCompanyPermission("media.upload"), upload.single("file"), mediaController.uploadMedia);
router.get("/", requireCompanyPermission("media.view"), mediaController.listMedia);
router.get("/stats", requireCompanyPermission("media.view"), mediaController.getMediaStats);
router.get("/:mediaId", requireCompanyPermission("media.view"), mediaController.getMedia);
router.patch("/:mediaId", requireCompanyPermission("media.manage"), mediaController.updateMedia);
router.delete("/:mediaId", requireCompanyPermission("media.manage"), mediaController.deleteMedia);

module.exports = router;

