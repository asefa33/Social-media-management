# Quick Start Guide - Media Library

## 🚀 Installation (5 minutes)

### Step 1: Install Backend Dependencies
```bash
cd backend
npm install
```

This will install the new dependencies:
- `multer` - File upload handling
- `sharp` - Image processing

> **Note:** If `npm install` times out (sharp has large native binaries), you can install manually:
> ```bash
> npm install multer@1.4.5-lts.1 sharp@0.33.0
> ```

### Step 2: Update Environment Variables
Add to your `backend/.env` file:
```env
BASE_URL=http://localhost:5000
UPLOAD_DIR=
```

> **Note:** `UPLOAD_DIR` is optional. If not set, defaults to `backend/uploads`

### Step 3: Start Servers
**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

The uploads directory (`backend/uploads`) will be created automatically on first startup.

## ✅ Verify Installation

### Backend Verification
Check the server startup logs for:
```
✅ Storage directory initialized: [path]/backend/uploads
🚀 Server running on http://localhost:5000
```

### Test API Endpoints
```bash
# Health check
curl http://localhost:5000/api/health

# Should see routes registered (look for media routes in logs)
```

### Frontend Verification
1. Open http://localhost:3000
2. Login to your account
3. Click "Media Library" in the sidebar navigation
4. You should see the Media Library page with empty state

## 📸 First Upload Test

### Method 1: Via UI (Recommended)
1. Navigate to http://localhost:3000/media-library
2. Click "Upload Files" button
3. Select an image file (JPG, PNG, GIF, WebP)
4. File should upload and appear in the grid

### Method 2: Via API (Testing)
```bash
# Replace [TOKEN] and [COMPANY_ID] with your actual values
curl -X POST http://localhost:5000/api/companies/[COMPANY_ID]/media \
  -H "Authorization: Bearer [TOKEN]" \
  -F "file=@/path/to/image.jpg" \
  -F "description=Test upload"
```

## 🎯 Quick Feature Tour

### Upload Files
1. Click "Upload Files" button
2. Select one or multiple files
3. Files upload instantly
4. View in grid or list mode

### Create Folders
1. Click "New Folder" button
2. Enter folder name
3. Optionally set description and color
4. Click "Create Folder"

### Organize Media
1. Click "Edit" on any media item
2. Add tags (comma-separated)
3. Add description and alt text
4. Move to a folder
5. Click "Save Changes"

### Search & Filter
1. Use search bar to find files by name
2. Filter by media type (Images, Videos, Documents)
3. Filter by folder (click folder to view contents)
4. Filter by tags (coming soon: tag filter UI)

### View Details
1. Click any media item
2. View full preview (images, videos)
3. See file details (size, dimensions, upload date)
4. Download or delete

## 🐛 Troubleshooting

### "npm install" times out
**Solution:** Install dependencies individually with longer timeout:
```bash
npm install multer@1.4.5-lts.1
npm install sharp@0.33.0 --timeout=600000
```

### "Failed to load media"
**Check:**
1. Backend is running on port 5000
2. You're logged in and have selected a workspace
3. Check browser console for errors
4. Check backend logs for errors

### "Failed to upload media"
**Check:**
1. File size is within limits:
   - Images: 10 MB max
   - Videos: 100 MB max
   - Documents: 25 MB max
2. File type is supported:
   - Images: JPG, PNG, GIF, WebP, SVG
   - Videos: MP4, MPEG, MOV, AVI, WebM
   - Documents: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV
3. Backend has write permissions to uploads directory

### Uploads directory not created
**Solution:** Create manually:
```bash
cd backend
mkdir uploads
chmod 755 uploads
```

### Images not displaying
**Check:**
1. `BASE_URL` in backend .env is correct (http://localhost:5000)
2. Static file serving is configured (already done in server.js)
3. Files exist in `backend/uploads/[companyId]/` directory
4. No CORS errors in browser console

### "Storage directory initialization failed"
**Check:**
1. Backend has write permissions in its directory
2. No antivirus blocking file creation
3. Sufficient disk space

## 📊 Verify Features

### ✅ Upload Features
- [ ] Upload single image
- [ ] Upload multiple images at once
- [ ] Upload video file
- [ ] Upload PDF document
- [ ] Upload progress indication
- [ ] Error handling for unsupported types

### ✅ Organization Features
- [ ] Create folder
- [ ] Upload to folder
- [ ] Navigate into folder
- [ ] Move file between folders
- [ ] Edit folder (name, color, description)
- [ ] Delete folder (files move to root)

### ✅ Media Management
- [ ] View media in grid mode
- [ ] View media in list mode
- [ ] Switch between view modes
- [ ] Edit media metadata (tags, description, alt text)
- [ ] Delete media file
- [ ] Download media file
- [ ] View media details (size, dimensions, date)

### ✅ Search & Filter
- [ ] Search by filename
- [ ] Filter by media type (image/video/document)
- [ ] View all media across folders
- [ ] Pagination (after uploading >24 files)

### ✅ Workspace Isolation
- [ ] Upload media in Workspace A
- [ ] Switch to Workspace B
- [ ] Verify Workspace A media is not visible
- [ ] Upload media in Workspace B
- [ ] Switch back to Workspace A
- [ ] Verify Workspace B media is not visible

## 🎨 Usage Examples

### Example 1: Organize Product Images
```
1. Create folder "Product Photos"
2. Upload all product images to this folder
3. Add tags: "product", "ecommerce", "2024"
4. Add descriptions for each image
5. Use in Post Composer
```

### Example 2: Campaign Assets
```
1. Create folder "Summer Campaign"
2. Set folder color to orange (#FFA500)
3. Upload campaign images and videos
4. Tag with "summer", "campaign", "promo"
5. Share with team (folder-based organization)
```

### Example 3: Social Media Templates
```
1. Create folder "Templates"
2. Upload template images
3. Tag with "template", "instagram", "linkedin"
4. Add alt text for accessibility
5. Quick access when creating posts
```

## 🔗 Integration with Post Composer

### Current Status
- ✅ Post model has `attachments` field
- ✅ Media Library fully functional
- 🔄 Post Composer integration pending

### Manual Integration (Optional)
To add media selection to AI Generator:

1. Import media library functions:
```javascript
import { listMedia } from "../../lib/media";
```

2. Add media selection state:
```javascript
const [selectedMedia, setSelectedMedia] = useState([]);
```

3. Add media picker button in the form

4. Include attachments when creating post:
```javascript
await createPost(activeCompany.companyId, {
  // ... existing fields
  attachments: selectedMedia.map(media => ({
    mediaId: media.id,
    url: media.url,
    mediaType: media.mediaType,
    filename: media.originalFilename,
  })),
});
```

## 📈 Performance Tips

### For Large Media Libraries
1. Use folders to organize (improves listing performance)
2. Use tags for categorization
3. Use search instead of browsing all
4. Consider pagination settings

### Storage Management
1. Monitor `backend/uploads` directory size
2. Implement cleanup for deleted media (soft deleted)
3. Consider moving to cloud storage (S3, Cloudinary) for production

### Image Optimization
1. Compress images before upload (or implement server-side compression)
2. Use WebP format when possible
3. Consider CDN for production deployment

## 🎉 You're Ready!

Your Media Library is now fully operational with:
- ✅ File uploads with validation
- ✅ Folder organization
- ✅ Tag management
- ✅ Search and filtering
- ✅ Grid and list views
- ✅ Image preview and details
- ✅ Workspace isolation
- ✅ Responsive design

**Next Steps:**
1. Upload some test media
2. Create folders and organize
3. Test search and filtering
4. Integrate with Post Composer (optional)
5. Deploy to production

## 📚 Documentation
See `MEDIA_LIBRARY_IMPLEMENTATION.md` for complete technical documentation.

## 🆘 Need Help?
- Check browser console for frontend errors
- Check backend terminal for server errors
- Verify all environment variables are set
- Ensure both servers are running
- Test API endpoints directly with curl

---

**Happy organizing!** 🎨📸
