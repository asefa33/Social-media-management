# 🚀 Quick Start - Dark Mode & Profile

## Instant Access (Already Working!)

### Theme Toggle
**Two ways to toggle:**

1. **User Menu** (Fastest)
   - Click your name/avatar (top right)
   - Click "Light Mode" or "Dark Mode"
   - Theme changes instantly!

2. **Profile Settings**
   - Click your name → "Profile Settings"
   - Go to "Appearance" tab
   - Click Light or Dark theme card

**Your preference is saved automatically!**

### Profile Management
1. Click your name/avatar (top right)
2. Click "Profile Settings"
3. Four tabs available:
   - **Profile** - Edit name, bio
   - **Security** - Change password
   - **Notifications** - Toggle alerts
   - **Appearance** - Change theme

---

## Testing (5 Minutes)

### Test 1: Toggle Dark Mode
```
1. Open dashboard (should be dark by default)
2. Click your name in top right
3. Click "Light Mode"
✅ Page turns light immediately

4. Click your name again
5. Click "Dark Mode"
✅ Page turns dark immediately

6. Refresh page
✅ Theme persists (stays dark)
```

### Test 2: Update Profile
```
1. Click your name → "Profile Settings"
2. Update your name: "John Doe"
3. Add bio: "Software developer"
4. Click "Save Changes"
✅ Success message appears

5. Refresh page
6. Check profile again
✅ Changes saved
```

### Test 3: Change Password
```
1. Go to Profile → Security tab
2. Enter current password
3. Enter new password: "newpass123"
4. Confirm: "newpass123"
5. Click "Change Password"
✅ Success message

6. Logout and login with new password
✅ Login successful
```

### Test 4: Toggle Notifications
```
1. Go to Profile → Notifications tab
2. Toggle "Weekly Reports" ON
✅ Switch turns blue immediately

3. Refresh page, go back to Notifications
✅ Setting is still ON
```

---

## Features at a Glance

### 🌙 Dark Mode
- **Default:** Dark theme
- **Toggle:** User menu or Appearance tab
- **Storage:** localStorage (persists forever)
- **Applies:** Automatically to all pages

### 👤 Profile
- **Avatar:** Gradient with initials (auto-generated)
- **Editable:** Name, Bio
- **Read-only:** Email (security)
- **Role:** Displayed badge (User/Admin)

### 🔒 Security
- **Change Password:** Current + New + Confirm
- **Validation:** Min 6 characters
- **Verification:** Current password checked
- **Logging:** Security events tracked

### 🔔 Notifications
- **Email Notifications** - Master toggle
- **Post Approvals** - Approval/rejection alerts
- **Publishing Alerts** - Publishing notifications
- **Weekly Reports** - Weekly summary emails

### 🎨 Appearance
- **Light Mode** - Bright and clear
- **Dark Mode** - Easy on eyes (default)
- **Preview:** Visual theme cards
- **Instant:** No page reload needed

---

## UI Overview

### User Menu (Top Right)
```
┌─────────────────────────┐
│ [👤] John Doe        [▼]│
├─────────────────────────┤
│ 👤 Profile Settings     │
│ ☀️  Light Mode          │  (or 🌙 Dark Mode)
│ ───────────────────────│
│ 🚪 Logout               │
└─────────────────────────┘
```

### Profile Page - Tabs
```
┌───────────────────────────────────────┐
│ Profile | Security | Notifications | Appearance │
├───────────────────────────────────────┤
│                                        │
│  [Tab Content]                        │
│                                        │
│  • Profile: Name, Bio, Role           │
│  • Security: Change Password          │
│  • Notifications: Toggle alerts       │
│  • Appearance: Light/Dark cards       │
│                                        │
└───────────────────────────────────────┘
```

---

## Keyboard Shortcuts

**None yet** - Future enhancement:
- `Ctrl+Shift+T` - Toggle theme
- `Ctrl+Shift+P` - Open profile
- `Alt+T` - Theme selector

---

## API Usage

### For Developers

**Update Profile:**
```javascript
const response = await fetch('http://localhost:5000/api/auth/profile', {
  method: 'PATCH',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  },
  body: JSON.stringify({
    name: 'New Name',
    bio: 'New bio text',
  }),
});
```

**Change Password:**
```javascript
const response = await fetch('http://localhost:5000/api/auth/change-password', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  },
  body: JSON.stringify({
    currentPassword: 'oldpass',
    newPassword: 'newpass',
  }),
});
```

**Update Preferences:**
```javascript
const response = await fetch('http://localhost:5000/api/auth/preferences', {
  method: 'PATCH',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  },
  body: JSON.stringify({
    preferences: {
      emailNotifications: true,
      postApprovals: false,
    },
  }),
});
```

---

## Common Issues

### Theme doesn't persist
**Cause:** localStorage blocked or cleared  
**Fix:** Check browser settings allow localStorage

### Profile updates don't save
**Cause:** Backend not running or token expired  
**Fix:** Restart backend, re-login to get fresh token

### Can't change password
**Cause:** Current password incorrect  
**Fix:** Use "Forgot Password" flow to reset

### Dark mode looks broken
**Cause:** Missing Tailwind dark: classes  
**Fix:** All pages should have dark: variants, report if missing

---

## Tips & Tricks

### 💡 Quick Theme Switch
- Use user menu for fastest theme toggle
- Changes apply instantly, no reload

### 💡 Profile Updates
- Name and bio save together
- Click "Save Changes" once
- Success message confirms save

### 💡 Password Security
- Use strong passwords (12+ chars recommended)
- Min 6 chars enforced
- Current password always required

### 💡 Notification Preferences
- Save automatically on toggle
- No "Save" button needed
- Changes apply immediately

---

## What's Already Working

✅ Dark mode with persistence  
✅ Light mode available  
✅ User menu with theme toggle  
✅ Profile page with 4 tabs  
✅ Name and bio editing  
✅ Password change with validation  
✅ Notification preferences  
✅ Theme selector in Appearance tab  
✅ Success/error messages  
✅ Loading states  
✅ Form validation  
✅ Responsive design  
✅ Security logging  

---

## Next Steps

**For Users:**
1. Try toggling theme right now!
2. Update your profile information
3. Set notification preferences
4. Customize your experience

**For Developers:**
1. Test all features (use checklist)
2. Add custom theme colors (future)
3. Implement avatar upload (future)
4. Add more preferences (future)

---

## Need Help?

**Documentation:**
- Full docs: `DARK_MODE_PROFILE_IMPLEMENTATION.md`
- API reference: See "API Endpoints" section

**Troubleshooting:**
- Check browser console for errors
- Verify backend is running
- Check authentication token
- Clear localStorage if issues persist

**Support:**
- Backend logs: Check terminal for errors
- Frontend errors: Check browser DevTools
- API testing: Use Postman/curl

---

## Summary

🎉 **Everything is working and ready to use!**

**Features:**
- ✅ Dark/Light mode toggle
- ✅ Profile management
- ✅ Password change
- ✅ Notification preferences
- ✅ Theme persistence

**Access:**
- Click your name (top right)
- Try theme toggle immediately!

**No installation needed** - Just use it! 🚀

---

**Happy customizing!** 🎨✨
