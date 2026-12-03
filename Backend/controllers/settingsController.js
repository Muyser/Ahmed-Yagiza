// controllers/settingsController.js
import Settings from '../models/Settings.js';

// 1. Get Settings (Public or Protected - usually public so site visitors can see contact/hall info)
export const getSettings = async (req, res) => {
  try {
    let settings = await Settings.findOne({ key: 'main' });
    if (!settings) {
      // إذا لم تكن موجودة، قم بإنشاء إعدادات افتراضية
      settings = await Settings.create({ key: 'main' });
    }
    res.status(200).json(settings);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while fetching settings' });
  }
};

// 2. Create Settings (Admin only - fallback if not created)
export const createSettings = async (req, res) => {
  try {
    const existing = await Settings.findOne({ key: 'main' });
    if (existing) {
      return res.status(400).json({ message: 'Settings already exist. Use update instead.' });
    }

    const newSettings = new Settings({
      key: 'main',
      ...req.body
    });

    await newSettings.save();
    res.status(201).json({ message: 'Settings created successfully', data: newSettings });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while creating settings' });
  }
};

// 3. Update Settings (Admin only)
export const updateSettings = async (req, res) => {
  try {
    let settings = await Settings.findOne({ key: 'main' });
    if (!settings) {
      settings = new Settings({ key: 'main' });
    }

    settings.hall_name = req.body.hall_name !== undefined ? req.body.hall_name : settings.hall_name;
    settings.hall_rate = req.body.hall_rate !== undefined ? Number(req.body.hall_rate) : settings.hall_rate;
    settings.hall_capacity = req.body.hall_capacity !== undefined ? Number(req.body.hall_capacity) : settings.hall_capacity;
    settings.hall_notes = req.body.hall_notes !== undefined ? req.body.hall_notes : settings.hall_notes;
    settings.contact_phone = req.body.contact_phone !== undefined ? req.body.contact_phone : settings.contact_phone;
    settings.contact_email = req.body.contact_email !== undefined ? req.body.contact_email : settings.contact_email;
    settings.contact_address = req.body.contact_address !== undefined ? req.body.contact_address : settings.contact_address;

    const updatedSettings = await settings.save();

    res.status(200).json({
      message: 'Settings updated successfully',
      data: updatedSettings
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Server error while updating settings' });
  }
};