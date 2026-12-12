const express = require("express");
const router = express.Router();
const {
    register,
    login,
    getMe,
    forgotPassword,
    verifyOtp,
    resetPassword,
    updateProfile,
    changePassword,
    updatePreferences,
    uploadAvatar,
} = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");
const { upload } = require("../middleware/uploadMiddleware");

router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/verify-otp", verifyOtp);
router.post("/reset-password", resetPassword);
router.get("/me", authMiddleware, getMe);
router.patch("/profile", authMiddleware, updateProfile);
router.post("/change-password", authMiddleware, changePassword);
router.patch("/preferences", authMiddleware, updatePreferences);
router.post("/avatar", authMiddleware, upload.single("avatar"), uploadAvatar);

module.exports = router;
