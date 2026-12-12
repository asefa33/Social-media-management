# Uploads Directory

This directory stores uploaded media files organized by company.

## Structure

```
uploads/
├── [companyId-1]/
│   ├── 1733587200000-a1b2c3d4e5f6g7h8.jpg
│   ├── 1733587201000-b2c3d4e5f6g7h8i9.mp4
│   └── 1733587202000-c3d4e5f6g7h8i9j0.pdf
├── [companyId-2]/
│   ├── 1733587203000-d4e5f6g7h8i9j0k1.png
│   └── 1733587204000-e5f6g7h8i9j0k1l2.jpg
└── README.md (this file)
```

## File Naming

Files are named with format: `{timestamp}-{random-hash}{extension}`

Example: `1733587200000-a1b2c3d4e5f6g7h8.jpg`
- `1733587200000` - Unix timestamp (milliseconds)
- `a1b2c3d4e5f6g7h8` - 16-character random hash
- `.jpg` - Original file extension

## Company Isolation

- Each company's files are stored in a separate directory
- Directory name is the MongoDB ObjectId of the company
- This ensures complete workspace isolation
- No cross-company file access possible

## Access URLs

Files are served via Express static middleware:

```
http://localhost:5000/uploads/{companyId}/{filename}
```

Example:
```
http://localhost:5000/uploads/507f1f77bcf86cd799439011/1733587200000-a1b2c3d4e5f6g7h8.jpg
```

## Security

1. **Authentication Required**: All upload and access operations require valid JWT token
2. **Company Verification**: Company membership is validated before any operations
3. **Unique Filenames**: Prevents filename collisions and predictable URLs
4. **Type Validation**: Only allowed file types can be uploaded
5. **Size Limits**: Enforced per file type (images: 10MB, videos: 100MB, documents: 25MB)

## Storage Management

### Current Size
Check storage usage:
```bash
du -sh uploads/
```

### Per-Company Usage
Check specific company:
```bash
du -sh uploads/{companyId}
```

### Cleanup
Deleted media files are marked as "inactive" in the database but files remain on disk.
To clean up inactive files:

```bash
# This is a manual operation - automated cleanup not yet implemented
# Find files older than 30 days with isActive=false
# Delete corresponding files from disk
```

## Backup Recommendations

1. **Regular Backups**: Include this directory in regular backups
2. **Cloud Sync**: Consider syncing to S3/Cloudinary for redundancy
3. **Version Control**: Do NOT commit this directory to git (already in .gitignore)

## Scaling Considerations

### For Production

#### Option 1: Local Storage with Dedicated Volume
```
- Mount dedicated volume at /uploads
- Regular snapshots/backups
- Monitor disk usage
- Set up alerts for space
```

#### Option 2: Cloud Storage (Recommended for Scale)
```
- Extend storageService.js to support S3/Cloudinary
- Change BASE_URL to CDN URL
- Keep metadata in MongoDB
- Files stored in cloud bucket
```

#### Option 3: Hybrid Approach
```
- Recent files on local storage (fast access)
- Older files moved to cloud storage (cost effective)
- Transparent URL generation
```

## Monitoring

Monitor these metrics:

1. **Total Storage Used**: Track growth over time
2. **Per-Company Usage**: Identify heavy users
3. **Upload Failures**: Monitor error rates
4. **File Access Patterns**: Identify frequently accessed files
5. **Disk Space**: Alert when >80% full

## Troubleshooting

### "ENOENT: no such file or directory"
- Uploads directory not created
- Run: `mkdir -p uploads && chmod 755 uploads`

### "EACCES: permission denied"
- Backend doesn't have write permissions
- Run: `chmod 755 uploads`
- Check folder ownership

### "Files not displaying in browser"
- Check BASE_URL in backend .env
- Verify static middleware is configured
- Check CORS settings
- Verify file exists: `ls uploads/{companyId}/`

### "Disk space full"
- Check total storage: `df -h`
- Check uploads size: `du -sh uploads/`
- Implement cleanup for old/unused files
- Consider moving to cloud storage

## Migration to Cloud Storage

To migrate from local to cloud storage:

1. **Update storageService.js**:
   ```javascript
   // Add S3/Cloudinary upload logic
   // Keep same interface
   ```

2. **Migrate Existing Files**:
   ```bash
   # Upload files to S3/Cloudinary
   # Update Media.url in database
   ```

3. **Update BASE_URL**:
   ```env
   BASE_URL=https://cdn.yoursite.com
   ```

4. **Test thoroughly**:
   - Verify all files accessible
   - Check upload works
   - Test download works

---

**Last Updated:** December 7, 2026  
**Directory Created:** Automatically on first file upload
