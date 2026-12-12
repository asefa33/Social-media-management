# 🚀 Pre-Launch Checklist - Media Library

Use this checklist to verify the Media Library implementation before going live.

## ✅ File Verification

### Backend Files Created
- [x] `backend/models/Media.js` - Media model
- [x] `backend/models/MediaFolder.js` - Folder model
- [x] `backend/controllers/mediaController.js` - Media controller (900+ lines)
- [x] `backend/middleware/uploadMiddleware.js` - Upload middleware
- [x] `backend/middleware/errorHandler.js` - Error handler
- [x] `backend/services/storageService.js` - Storage service
- [x] `backend/routes/mediaRoutes.js` - Media routes
- [x] `backend/routes/mediaFolderRoutes.js` - Folder routes

### Backend Files Modified
- [x] `backend/server.js` - Routes registered, static serving, storage init
- [x] `backend/models/Post.js` - Attachments field added
- [x] `backend/package.json` - Dependencies added (multer, sharp)
- [x] `backend/.env.example` - Variables added (BASE_URL, UPLOAD_DIR)

### Frontend Files Created
- [x] `frontend/app/media-library/page.js` - Media Library page (1,500+ lines)
- [x] `frontend/lib/media.js` - API client library

### Frontend Files Modified
- [x] `frontend/app/page.js` - Navigation updated with Media Library link

### Documentation Created
- [x] `MEDIA_LIBRARY_IMPLEMENTATION.md` - Complete technical docs
- [x] `QUICK_START_MEDIA_LIBRARY.md` - Quick start guide
- [x] `IMPLEMENTATION_COMPLETE_SUMMARY.md` - Implementation summary
- [x] `PRE_LAUNCH_CHECKLIST.md` - This checklist
- [x] `backend/uploads/README.md` - Uploads directory documentation

---

## 🔧 Installation Steps

### Step 1: Install Dependencies
```bash
cd backend
npm install
```

**Expected Result:**
- ✅ multer@1.4.5-lts.1 installed
- ✅ sharp@0.33.0 installed (or skip if timeout)
- ✅ No error messages

**If Sharp Times Out:**
```bash
npm install multer@1.4.5-lts.1
# Skip sharp - feature still works without it
```

### Step 2: Environment Configuration
Add to `backend/.env`:
```env
BASE_URL=http://localhost:5000
UPLOAD_DIR=
```

**Verify:**
- [ ] BASE_URL matches your backend URL
- [ ] UPLOAD_DIR is empty (uses default) or custom path

### Step 3: Start Backend
```bash
cd backend
npm run dev
```

**Expected Console Output:**
```
✅ Storage directory initialized: [path]/backend/uploads
✅ Database connected
🚀 Server running on http://localhost:5000
📚 API Documentation: http://localhost:5000/api-docs
🏥 Health Check: http://localhost:5000/api/health
```

**Verify:**
- [ ] No startup errors
- [ ] Storage directory initialized message
- [ ] Server running on port 5000
- [ ] All routes registered (check logs for media routes)

### Step 4: Start Frontend
```bash
cd frontend
npm run dev
```

**Expected Console Output:**
```
✓ Ready in X ms
○ Local: http://localhost:3000
```

**Verify:**
- [ ] No build errors
- [ ] Server running on port 3000
- [ ] No TypeScript/ESLint errors

---

## 🧪 Functional Testing

### Test 1: Access Media Library
1. Open http://localhost:3000
2. Login with valid credentials
3. Click "Media Library" in sidebar

**Expected Result:**
- [ ] Media Library page loads
- [ ] Empty state displayed (if no media)
- [ ] "Upload Files" button visible
- [ ] "New Folder" button visible
- [ ] No console errors

### Test 2: Upload Single Image
1. Click "Upload Files"
2. Select a JPG/PNG image (< 10MB)
3. Wait for upload

**Expected Result:**
- [ ] File uploads successfully
- [ ] Success message appears
- [ ] Image appears in grid view
- [ ] Thumbnail displays correctly
- [ ] No errors in console or backend logs

### Test 3: Upload Multiple Files
1. Click "Upload Files"
2. Select multiple images (3-5 files)
3. Wait for uploads

**Expected Result:**
- [ ] All files upload
- [ ] Progress indication shown
- [ ] All files appear in grid
- [ ] No upload failures

### Test 4: Create Folder
1. Click "New Folder"
2. Enter name: "Test Folder"
3. Choose color (e.g., blue)
4. Click "Create Folder"

**Expected Result:**
- [ ] Modal closes
- [ ] Success message appears
- [ ] Folder appears in folder section
- [ ] Folder has correct color
- [ ] Media count shows 0

### Test 5: Upload to Folder
1. Create a folder (if not done)
2. Click the folder to open it
3. Click "Upload Files"
4. Select and upload an image

**Expected Result:**
- [ ] File uploads to folder
- [ ] File appears in folder view
- [ ] Folder media count increments
- [ ] File not visible in root folder view

### Test 6: Search Media
1. Upload several files with different names
2. Enter search term in search bar
3. Wait for results

**Expected Result:**
- [ ] Only matching files appear
- [ ] Search is case-insensitive
- [ ] Clear search shows all files
- [ ] No errors

### Test 7: Filter by Type
1. Upload image, video, and PDF files
2. Select "Images" from type filter
3. Verify only images shown
4. Select "Documents"
5. Verify only documents shown

**Expected Result:**
- [ ] Filters work correctly
- [ ] "All Types" shows everything
- [ ] No errors

### Test 8: Edit Media
1. Click any media item to open details
2. Click "Edit"
3. Add description: "Test description"
4. Add tags: "test, sample"
5. Add alt text: "Test image"
6. Click "Save Changes"

**Expected Result:**
- [ ] Modal closes
- [ ] Success message appears
- [ ] Changes saved (reopen to verify)
- [ ] Tags visible in list view

### Test 9: Delete Media
1. Click any media item
2. Click "Delete" button
3. Confirm deletion

**Expected Result:**
- [ ] Confirmation dialog appears
- [ ] After confirming, file disappears
- [ ] Success message shown
- [ ] File not in database (soft deleted)

### Test 10: View Modes
1. Ensure media is displayed
2. Click grid icon (should already be selected)
3. Click list icon

**Expected Result:**
- [ ] Grid view shows thumbnails in grid
- [ ] List view shows details with thumbnails
- [ ] Both views display all media
- [ ] Switch is smooth, no errors

### Test 11: Pagination
1. Upload more than 24 files
2. Scroll to bottom
3. Verify pagination controls appear

**Expected Result:**
- [ ] Pagination shows (Page 1 of X)
- [ ] "Next" button enabled
- [ ] Click "Next" loads page 2
- [ ] "Previous" button works
- [ ] Page numbers accurate

### Test 12: Workspace Isolation
1. Upload media in Workspace A
2. Switch to Workspace B (if available)
3. Navigate to Media Library

**Expected Result:**
- [ ] Workspace A media not visible in Workspace B
- [ ] Upload media in Workspace B
- [ ] Switch back to Workspace A
- [ ] Workspace B media not visible in Workspace A
- [ ] Each workspace has separate media

---

## 🔒 Security Testing

### Test 1: Authentication Required
1. Logout
2. Try to access `/media-library` directly

**Expected Result:**
- [ ] Redirected to login
- [ ] Cannot access without authentication

### Test 2: API Authentication
```bash
# Try without token
curl http://localhost:5000/api/companies/COMPANY_ID/media
```

**Expected Result:**
- [ ] 401 Unauthorized error
- [ ] "Not authenticated" or similar message

### Test 3: Company Isolation (API)
```bash
# Try to access another company's media
curl http://localhost:5000/api/companies/WRONG_COMPANY_ID/media \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Expected Result:**
- [ ] 403 Forbidden or empty result
- [ ] Cannot access other company's media

### Test 4: File Type Validation
1. Try uploading .exe or .bat file

**Expected Result:**
- [ ] Upload rejected
- [ ] Error message: "File type not allowed"

### Test 5: File Size Validation
1. Try uploading >10MB image

**Expected Result:**
- [ ] Upload rejected
- [ ] Error message about file size limit

---

## 📊 Database Verification

### Check Collections Created
```javascript
// In MongoDB shell or Compass
show collections
// Should see: media, mediafolders
```

**Verify:**
- [ ] `media` collection exists
- [ ] `mediafolders` collection exists

### Check Indexes
```javascript
db.media.getIndexes()
```

**Expected Indexes:**
- [ ] _id index (default)
- [ ] companyId index
- [ ] filename index (unique)
- [ ] Text index on filename, description, tags, altText
- [ ] Compound indexes for queries

### Check Sample Document
```javascript
db.media.findOne()
```

**Verify Fields:**
- [ ] companyId (ObjectId)
- [ ] uploadedBy (ObjectId)
- [ ] filename (string, unique)
- [ ] storagePath (string)
- [ ] url (string, full URL)
- [ ] mimeType (string)
- [ ] fileSize (number)
- [ ] mediaType (string: image|video|document|other)
- [ ] dimensions (object, optional)
- [ ] tags (array)
- [ ] isActive (boolean)
- [ ] createdAt, updatedAt (dates)

---

## 📁 File System Verification

### Check Uploads Directory
```bash
cd backend
ls -la uploads/
```

**Expected:**
- [ ] `uploads/` directory exists
- [ ] Subdirectories for each company (by ObjectId)
- [ ] Files in company directories
- [ ] README.md in uploads/

### Check File Naming
```bash
ls uploads/COMPANY_ID/
```

**Expected Format:**
```
1733587200000-a1b2c3d4e5f6g7h8.jpg
[timestamp]-[16-char-hash].[extension]
```

**Verify:**
- [ ] Files follow naming convention
- [ ] Extensions preserved
- [ ] Unique filenames (no collisions)

### Check File Access
```bash
# Try to access file URL in browser
http://localhost:5000/uploads/COMPANY_ID/FILENAME
```

**Expected Result:**
- [ ] File downloads or displays
- [ ] Correct MIME type
- [ ] No CORS errors

---

## 🎨 UI/UX Verification

### Desktop View
**Screen: 1920x1080**
- [ ] Layout responsive
- [ ] Grid shows 6 columns
- [ ] No horizontal scroll
- [ ] All buttons accessible
- [ ] Modals centered

### Tablet View
**Screen: 768x1024**
- [ ] Layout adapts
- [ ] Grid shows 3-4 columns
- [ ] Navigation collapsible
- [ ] Modals fit screen

### Mobile View
**Screen: 375x667**
- [ ] Layout works on small screen
- [ ] Grid shows 2 columns
- [ ] Buttons accessible
- [ ] Modals fit screen
- [ ] No text cutoff

### Dark Mode
- [ ] All components use dark theme
- [ ] Text readable (contrast OK)
- [ ] Buttons visible
- [ ] Hover states work
- [ ] Matches rest of platform

### Accessibility
- [ ] Buttons have accessible labels
- [ ] Images have alt text options
- [ ] Forms keyboard navigable
- [ ] Focus indicators visible
- [ ] Screen reader compatible

---

## 🔧 Backend Code Verification

### Server.js Updates
```javascript
// Verify these lines exist in server.js
const mediaRoutes = require("./routes/mediaRoutes");
const mediaFolderRoutes = require("./routes/mediaFolderRoutes");
const { initializeStorage } = require("./services/storageService");

// Static serving
app.use("/uploads", express.static(uploadDir));

// Routes registered
app.use("/api/companies/:companyId/media", mediaRoutes);
app.use("/api/companies/:companyId/media-folders", mediaFolderRoutes);

// Storage initialized
await initializeStorage();
```

**Verify:**
- [ ] All imports present
- [ ] Static middleware configured
- [ ] Routes registered
- [ ] Storage initialization called

### Post Model Update
```javascript
// Verify attachments field in backend/models/Post.js
attachments: [
  {
    mediaId: { type: mongoose.Schema.Types.ObjectId, ref: "Media" },
    url: { type: String },
    mediaType: { type: String },
    filename: { type: String },
  },
],
```

**Verify:**
- [ ] Attachments field exists
- [ ] Structure matches above

---

## 🚨 Error Handling Verification

### Test Error Scenarios

#### 1. Network Error
1. Stop backend
2. Try to upload file in frontend

**Expected:**
- [ ] Error message displayed
- [ ] No crash
- [ ] Can retry after restart

#### 2. Invalid File Type
1. Try uploading .exe file

**Expected:**
- [ ] Upload rejected with error message
- [ ] No backend crash
- [ ] Error logged

#### 3. Database Connection Lost
1. Stop MongoDB
2. Try to list media

**Expected:**
- [ ] Error message displayed
- [ ] Backend doesn't crash (tries to reconnect)
- [ ] User-friendly error

#### 4. Disk Full (Simulation)
Not easily testable locally, but verify:
- [ ] Error handler catches storage errors
- [ ] User gets meaningful message
- [ ] Logged for monitoring

---

## 📈 Performance Verification

### Upload Performance
1. Upload single 5MB image
2. Measure time

**Expected:**
- [ ] Upload completes in < 5 seconds (local)
- [ ] No timeout errors
- [ ] Responsive during upload

### List Performance
1. Upload 100+ files
2. Navigate to Media Library
3. Measure load time

**Expected:**
- [ ] Page loads in < 2 seconds
- [ ] Pagination works smoothly
- [ ] No lag when scrolling
- [ ] Database queries efficient

### Search Performance
1. With 100+ files, search for term
2. Measure response time

**Expected:**
- [ ] Results appear in < 1 second
- [ ] Text index working
- [ ] No lag during typing

---

## ✅ Final Go/No-Go Decision

### Critical Must-Pass Items
- [ ] Backend starts without errors
- [ ] Frontend builds and starts
- [ ] Can upload file successfully
- [ ] Can view uploaded file
- [ ] Workspace isolation works
- [ ] Authentication enforced
- [ ] No security vulnerabilities

### Non-Critical (Can Fix Later)
- Sharp not installed (dimensions won't be extracted)
- UI polish tweaks
- Additional features

### Launch Decision
- [ ] All critical items passed
- [ ] No blocking bugs found
- [ ] Documentation complete
- [ ] Ready for user testing

---

## 🎉 Post-Launch Tasks

### Immediate (Day 1)
- [ ] Monitor error logs
- [ ] Check upload success rate
- [ ] Verify no crashes
- [ ] Monitor storage usage

### Week 1
- [ ] Gather user feedback
- [ ] Fix any bugs found
- [ ] Optimize performance if needed
- [ ] Add requested features

### Month 1
- [ ] Review storage usage
- [ ] Consider cloud storage migration
- [ ] Add advanced features
- [ ] Integrate with Post Composer

---

## 📞 Support Resources

### Documentation
- Technical: `MEDIA_LIBRARY_IMPLEMENTATION.md`
- Quick Start: `QUICK_START_MEDIA_LIBRARY.md`
- Summary: `IMPLEMENTATION_COMPLETE_SUMMARY.md`

### Troubleshooting
- See "Troubleshooting" section in Quick Start guide
- Check backend logs for errors
- Check browser console for frontend errors
- Verify environment variables

### Common Issues
1. **Sharp won't install:** Skip it, feature works without
2. **Files not displaying:** Check BASE_URL and static serving
3. **Can't upload:** Check file type/size, auth token
4. **Workspace isolation broken:** Check companyId in requests

---

**Last Updated:** December 7, 2026  
**Status:** Ready for Testing  

✅ **All items checked = Ready to Launch!**
