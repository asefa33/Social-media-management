/**
 * Quick test script for notification system
 * Usage: node scripts/test-notifications.js
 */

require("dotenv").config();
const mongoose = require("mongoose");
const {
  createNotification,
  notifyPostPublished,
  notifyPostFailed,
  getUnreadCount,
} = require("../services/notificationService");

async function testNotifications() {
  try {
    console.log("🔌 Connecting to database...");
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
    if (!mongoUri) {
      console.log("❌ No MONGODB_URI or MONGO_URI found in environment");
      process.exit(1);
    }
    await mongoose.connect(mongoUri);
    console.log("✅ Connected to database\n");

    // Find a user to test with
    const User = require("../models/User");
    const user = await User.findOne();

    if (!user) {
      console.log("❌ No users found. Create a user first.");
      process.exit(1);
    }

    console.log(`👤 Testing with user: ${user.email}\n`);

    // Test 1: Create a simple notification
    console.log("📝 Test 1: Creating a simple notification...");
    const notification1 = await createNotification({
      userId: user._id,
      type: "system",
      title: "Welcome to Notifications!",
      message: "This is a test notification from the notification system.",
      link: "/",
    });
    console.log("✅ Created notification:", notification1?._id);

    // Test 2: Create post published notification
    console.log("\n📝 Test 2: Creating post published notification...");
    const mockPost = {
      _id: new mongoose.Types.ObjectId(),
      content: "This is a test post content that was successfully published",
    };
    const notification2 = await notifyPostPublished(
      user._id,
      null,
      mockPost,
      "Telegram"
    );
    console.log("✅ Created notification:", notification2?._id);

    // Test 3: Create post failed notification
    console.log("\n📝 Test 3: Creating post failed notification...");
    const notification3 = await notifyPostFailed(
      user._id,
      null,
      mockPost,
      "Facebook",
      "Invalid access token"
    );
    console.log("✅ Created notification:", notification3?._id);

    // Test 4: Get unread count
    console.log("\n📝 Test 4: Getting unread count...");
    const unreadCount = await getUnreadCount(user._id);
    console.log(`✅ Unread notifications: ${unreadCount}`);

    console.log("\n✅ All tests passed!");
    console.log(
      "\n💡 Check your notifications in the frontend by clicking the bell icon."
    );
    console.log(`   User: ${user.email}`);
  } catch (error) {
    console.error("❌ Test failed:", error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log("\n🔌 Disconnected from database");
  }
}

testNotifications();
