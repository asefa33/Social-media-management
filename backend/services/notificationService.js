const Notification = require("../models/Notification");

/**
 * Create notification helper
 * @param {Object} options - Notification options
 * @param {String} options.userId - User ID to notify
 * @param {String} options.companyId - Company ID (optional)
 * @param {String} options.type - Notification type
 * @param {String} options.title - Notification title
 * @param {String} options.message - Notification message
 * @param {String} options.link - Link to navigate to (optional)
 * @param {Object} options.metadata - Additional metadata (optional)
 */
const createNotification = async ({
  userId,
  companyId,
  type,
  title,
  message,
  link,
  metadata = {},
}) => {
  try {
    const notification = await Notification.create({
      userId,
      companyId,
      type,
      title,
      message,
      link,
      metadata,
    });

    return notification;
  } catch (error) {
    console.error("Failed to create notification:", error);
    // Don't throw - notifications should be non-blocking
    return null;
  }
};

/**
 * Notify about post published successfully
 */
const notifyPostPublished = async (userId, companyId, post, platform) => {
  return createNotification({
    userId,
    companyId,
    type: "post_published",
    title: "Post Published Successfully",
    message: `Your post "${post.content?.substring(0, 50)}..." was published to ${platform}`,
    link: `/content-history?postId=${post._id}`,
    metadata: {
      postId: post._id,
      platform,
    },
  });
};

/**
 * Notify about post publishing failure
 */
const notifyPostFailed = async (userId, companyId, post, platform, error) => {
  return createNotification({
    userId,
    companyId,
    type: "post_failed",
    title: "Post Publishing Failed",
    message: `Failed to publish "${post.content?.substring(0, 50)}..." to ${platform}: ${error}`,
    link: `/content-history?postId=${post._id}`,
    metadata: {
      postId: post._id,
      platform,
      error,
    },
  });
};

/**
 * Notify about post approval
 */
const notifyPostApproved = async (userId, companyId, post, approvedBy) => {
  return createNotification({
    userId,
    companyId,
    type: "post_approved",
    title: "Post Approved",
    message: `Your post "${post.content?.substring(0, 50)}..." was approved by ${approvedBy}`,
    link: `/content-history?postId=${post._id}`,
    metadata: {
      postId: post._id,
      approvedBy,
    },
  });
};

/**
 * Notify about post rejection
 */
const notifyPostRejected = async (userId, companyId, post, rejectedBy, reason) => {
  return createNotification({
    userId,
    companyId,
    type: "post_rejected",
    title: "Post Rejected",
    message: `Your post "${post.content?.substring(0, 50)}..." was rejected: ${reason}`,
    link: `/content-history?postId=${post._id}`,
    metadata: {
      postId: post._id,
      rejectedBy,
      reason,
    },
  });
};

/**
 * Notify about post needing approval
 */
const notifyPostNeedsApproval = async (userId, companyId, post, createdBy) => {
  return createNotification({
    userId,
    companyId,
    type: "post_needs_approval",
    title: "Post Awaiting Approval",
    message: `${createdBy} submitted a post for your approval: "${post.content?.substring(0, 50)}..."`,
    link: `/pending-approvals?postId=${post._id}`,
    metadata: {
      postId: post._id,
      createdBy,
    },
  });
};

/**
 * Notify about team member invitation
 */
const notifyMemberInvited = async (userId, companyId, company, invitedBy) => {
  return createNotification({
    userId,
    companyId,
    type: "member_invited",
    title: "Team Invitation",
    message: `${invitedBy} invited you to join ${company.name}`,
    link: `/company/members`,
    metadata: {
      invitedBy,
      companyName: company.name,
    },
  });
};

/**
 * Notify about team member joining
 */
const notifyMemberJoined = async (userId, companyId, memberName, company) => {
  return createNotification({
    userId,
    companyId,
    type: "member_joined",
    title: "New Team Member",
    message: `${memberName} joined ${company.name}`,
    link: `/company/members`,
    metadata: {
      memberName,
      companyName: company.name,
    },
  });
};

/**
 * Notify system message
 */
const notifySystem = async (userId, companyId, title, message, link = null) => {
  return createNotification({
    userId,
    companyId,
    type: "system",
    title,
    message,
    link,
    metadata: {},
  });
};

/**
 * Notify multiple users
 */
const notifyMultipleUsers = async (userIds, notificationData) => {
  const promises = userIds.map((userId) =>
    createNotification({ ...notificationData, userId })
  );
  return Promise.allSettled(promises);
};

/**
 * Get user's unread notification count
 */
const getUnreadCount = async (userId) => {
  try {
    const count = await Notification.countDocuments({
      userId,
      read: false,
    });
    return count;
  } catch (error) {
    console.error("Failed to get unread count:", error);
    return 0;
  }
};

/**
 * Mark all notifications as read for a user
 */
const markAllAsReadForUser = async (userId) => {
  try {
    await Notification.updateMany(
      { userId, read: false },
      { read: true, readAt: new Date() }
    );
    return true;
  } catch (error) {
    console.error("Failed to mark all as read:", error);
    return false;
  }
};

/**
 * Delete old read notifications (cleanup)
 * Call this periodically (e.g., via cron job)
 */
const cleanupOldNotifications = async (daysOld = 30) => {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await Notification.deleteMany({
      read: true,
      readAt: { $lt: cutoffDate },
    });

    console.log(`Cleaned up ${result.deletedCount} old notifications`);
    return result.deletedCount;
  } catch (error) {
    console.error("Failed to cleanup notifications:", error);
    return 0;
  }
};

module.exports = {
  createNotification,
  notifyPostPublished,
  notifyPostFailed,
  notifyPostApproved,
  notifyPostRejected,
  notifyPostNeedsApproval,
  notifyMemberInvited,
  notifyMemberJoined,
  notifySystem,
  notifyMultipleUsers,
  getUnreadCount,
  markAllAsReadForUser,
  cleanupOldNotifications,
};
