// controllers/galleryController.js
import Gallery from '../models/Gallery.js';
import cloudinary from '../config/cloudinary.js';
import streamifier from 'streamifier';

// Helper function to upload buffer to Cloudinary
const uploadToCloudinary = (buffer, resourceType = 'auto') => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: 'gallery', resource_type: resourceType },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
};

// 1. Get All Gallery Items (Public endpoint)
export const getAllGalleryItems = async (req, res) => {
  try {
    const items = await Gallery.find().sort({ created_date: -1 }).limit(500);
    res.status(200).json(items);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching gallery items' });
  }
};

// 2. Get Single Gallery Item by ID (Public endpoint)
export const getGalleryItemById = async (req, res) => {
  try {
    const item = await Gallery.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: 'Gallery item not found' });
    }
    res.status(200).json(item);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching gallery item' });
  }
};

// 3. Create Gallery Item (Admin only)
export const createGalleryItem = async (req, res) => {
  try {
    const { title, description } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: 'Media file (image or video) is required' });
    }

    // Determine resource type for Cloudinary
    let resourceType = 'image';
    let mediaType = 'image';
    if (req.file.mimetype.startsWith('video/')) {
      resourceType = 'video';
      mediaType = 'video';
    }

    const cloudinaryResult = await uploadToCloudinary(req.file.buffer, resourceType);

    const newItem = new Gallery({
      title,
      description: description || '',
      media_url: cloudinaryResult.secure_url,
      media_type: mediaType
    });

    await newItem.save();

    res.status(201).json({ 
      message: 'Gallery item created successfully', 
      data: newItem 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while creating gallery item' });
  }
};

// 4. Update Gallery Item (Admin only)
export const updateGalleryItem = async (req, res) => {
  try {
    const item = await Gallery.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: 'Gallery item not found' });
    }

    let updateData = { ...req.body };

    // If a new media file is uploaded, upload to Cloudinary and update URL/type
    if (req.file) {
      let resourceType = 'image';
      let mediaType = 'image';
      if (req.file.mimetype.startsWith('video/')) {
        resourceType = 'video';
        mediaType = 'video';
      }

      const cloudinaryResult = await uploadToCloudinary(req.file.buffer, resourceType);
      updateData.media_url = cloudinaryResult.secure_url;
      updateData.media_type = mediaType;
    }

    const updatedItem = await Gallery.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    res.status(200).json({ 
      message: 'Gallery item updated successfully', 
      data: updatedItem 
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating gallery item' });
  }
};

// 5. Delete Gallery Item (Admin only)
export const deleteGalleryItem = async (req, res) => {
  try {
    const item = await Gallery.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: 'Gallery item not found' });
    }

    await Gallery.findByIdAndDelete(req.params.id);

    res.status(200).json({ message: 'Gallery item deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while deleting gallery item' });
  }
};