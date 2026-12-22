// controllers/programController.js
import Program from '../models/Program.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import cloudinary from '../config/cloudinary.js';
import streamifier from 'streamifier';

// دالة مساعدة لرفع الملفات والوسائط إلى Cloudinary
const uploadToCloudinary = (buffer, resourceType = 'auto') => {
  return new Promise((resolve, reject) => {
    const isVideo = resourceType === 'video' || resourceType === 'auto';
    const uploadMethod = isVideo && buffer.length > 20 * 1024 * 1024
      ? cloudinary.uploader.upload_large_stream
      : cloudinary.uploader.upload_stream;

    const uploadStream = uploadMethod(
      {
        folder: 'shkour/programs',
        resource_type: resourceType,
        chunk_size: 6 * 1024 * 1024,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );

    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
};

const parseBoolean = (val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') return val.toLowerCase().trim() === 'true';
  return Boolean(val);
};

// التحقق مما إذا كان البرنامج قد أنشأه المدير الحالي
const isAdminOwnProgram = (program, user) => {
  if (!user || user.role !== 'admin') return false;
  const userId = user._id.toString();
  if (program.created_by) {
    return program.created_by.toString() === userId && program.created_by_role === 'admin';
  }
  return program.trainer_id && program.trainer_id.toString() === userId;
};

// معرفات حسابات المدراء (لتمييز برامج الإدارة عن برامج المدربين حتى في البيانات القديمة)
const getAdminIds = async () => {
  const ids = await User.find({ role: 'admin' }).distinct('_id');
  return ids.map((id) => id.toString());
};

// هل البرنامج أنشأته الإدارة؟
const isAdminCreatedProgram = (program, adminIds = []) => {
  if (program.created_by_role === 'admin') return true;
  const owner = program.trainer_id ? program.trainer_id.toString() : '';
  const creator = program.created_by ? program.created_by.toString() : '';
  return (owner && adminIds.includes(owner)) || (creator && adminIds.includes(creator));
};

// شرط الظهور للعامة:
// - (منشور): برنامج إدارة منشور أو برنامج مدرب معتمد
// - (معتمد) قيمة قديمة: تظهر لبرامج المدربين فقط (برامج الإدارة القديمة بهذه الحالة تعتبر غير منشورة)
const publicVisibilityFilter = (adminIds = []) => ({
  $or: [
    { status: 'منشور' },
    { status: 'معتمد', created_by_role: { $ne: 'admin' }, trainer_id: { $nin: adminIds } },
  ],
});

// 1. جلب البرامج للموقع العام (المنشورة والمعتمدة والظاهرة فقط)
export const getPublicPrograms = async (req, res) => {
  try {
    // owner (اختياري): admin = برامج الإدارة فقط، trainer = برامج المدربين فقط
    const { type, modality, search, owner } = req.query;
    const allowedTypes = ['دورة_تدريبية', 'ورشة_عمل'];

    const adminIds = await getAdminIds();
    let query = {
      ...publicVisibilityFilter(adminIds),
      is_active: true
    };

    // التحقق من النوع المرسل (يدعم نوع واحد أو عدة أنواع مفصولة بفاصلة)
    if (type && type !== 'all') {
      const requestedTypes = type
        .split(',')
        .map((t) => t.trim())
        .filter((t) => allowedTypes.includes(t));

      if (requestedTypes.length === 1) {
        query.type = requestedTypes[0];
      } else if (requestedTypes.length > 1) {
        query.type = { $in: requestedTypes };
      } else {
        // في حال إرسال قيمة غير صالحة خارج الـ enum
        return res.status(400).json({ message: 'نوع البرنامج غير صالح. القيم المسموحة: دورة_تدريبية أو ورشة_عمل' });
      }
    }

    if (modality && modality !== 'all') {
      query.modality = modality;
    }

    if (search) {
      query.title = { $regex: search, $options: 'i' };
    }

    const programs = await Program.find(query).sort({ sort_order: 1, created_date: -1 });

    // owner_type يُحسب في الخادم حتى لا تخمّن الواجهة من صاحب البرنامج
    let items = programs.map((p) => ({
      ...p.toObject(),
      owner_type: isAdminCreatedProgram(p, adminIds) ? 'admin' : 'trainer',
    }));
    if (owner === 'admin' || owner === 'trainer') {
      items = items.filter((p) => p.owner_type === owner);
    }

    res.status(200).json(items);
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ في الخادم أثناء جلب البرامج' });
  }
};

// جلب تفاصيل برنامج عام بالـ ID بدون تسجيل دخول (يُرجع البرامج المنشورة فقط)
export const getPublicProgramById = async (req, res) => {
  try {
    const adminIds = await getAdminIds();
    const program = await Program.findOne({
      _id: req.params.id,
      ...publicVisibilityFilter(adminIds),
    }).populate('trainer_id', 'full_name name avatar');

    if (!program) {
      return res.status(404).json({ message: 'البرنامج غير موجود أو غير متاح للعرض العام' });
    }

    res.status(200).json(program);
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ message: 'معرّف البرنامج غير صالح' });
    }
    res.status(500).json({ message: error.message || 'خطأ أثناء جلب تفاصيل البرنامج' });
  }
};

// 2. جلب جميع البرامج (لوحة التحكم للمدير مع التصفية)
export const getAllProgramsAdmin = async (req, res) => {
  try {
    const { status } = req.query;
    let query = {};
    if (status && status !== 'all') {
      query.status = status;
    }

    const [programs, adminIds] = await Promise.all([
      Program.find(query).sort({ created_date: -1 }),
      getAdminIds(),
    ]);

    // owner_type يحدد نوع الإجراءات في لوحة المدير: admin = نشر/إلغاء نشر، trainer = اعتماد/إلغاء اعتماد
    const items = programs.map((p) => ({
      ...p.toObject(),
      owner_type: isAdminCreatedProgram(p, adminIds) ? 'admin' : 'trainer',
    }));

    res.status(200).json({ items });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ في الخادم أثناء جلب برامج المدير' });
  }
};

// 3. جلب البرامج الخاصة بالمدرب المسجل فقط
export const getTrainerPrograms = async (req, res) => {
  try {
    // جلب البرامج التي تطابق معرف المدرب أو التي يكون فيها الـ trainer_id مطابقاً لنص الـ ID
    const programs = await Program.find({
      $or: [
        { trainer_id: req.user._id },
        { trainer_id: req.user._id.toString() }
      ]
    }).sort({ created_date: -1 });

    res.status(200).json(programs);
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ في الخادم أثناء جلب برامج المدرب' });
  }
};

// 4. جلب برنامج محدد بالـ ID (للمدير، أو المدرب المالك، أو العام إذا كان منشورا)
export const getProgramById = async (req, res) => {
  try {
    const program = await Program.findById(req.params.id);
    if (!program) {
      return res.status(404).json({ message: 'البرنامج غير موجود' });
    }
    res.status(200).json(program);
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء جلب تفاصيل البرنامج' });
  }
};

// 5. إنشاء برنامج جديد (مدير أو مدرب)
export const createProgram = async (req, res) => {
  try {
    const {
      title,
      type,
      modality,
      description,
      price,
      currency,
      audience,
      sort_order,
      is_active,
      is_registration_open,
      location,
      date,
      time,
      capacity,
      meeting_url,
      duration,
      outcomes,
      requirements,
      honors
    } = req.body;

    if (!title || !description) {
      return res.status(400).json({ message: 'العنوان والوصف مطلوبان' });
    }

    let imageUrl = req.body.image_url || '';
    if (req.file) {
      imageUrl = await uploadToCloudinary(req.file.buffer, 'image');
    }

    const isAdmin = req.user.role === 'admin';
    const initialStatus = isAdmin ? 'منشور' : 'قيد_الانتظار';

    // التسجيل مفتوح افتراضياً؛ المدير فقط يمكنه إغلاقه/فتحه لبرامجه، والمدرب لا يملك صلاحية تغيير حالة التسجيل
    const registrationOpen =
      isAdmin && is_registration_open !== undefined
        ? parseBoolean(is_registration_open)
        : true;

    const parseArray = (input) => {
      if (Array.isArray(input)) return input;
      if (typeof input === 'string') return input.split('\n').filter(Boolean);
      return [];
    };

    const newProgram = new Program({
      title: title.trim(),
      type: type || 'دورة_تدريبية',
      modality: modality || 'عن_بعد',
      description: description.trim(),
      price: price ? Number(price) : 0,
      currency: currency || 'RWF',
      audience: audience || '',
      image_url: imageUrl,
      sort_order: sort_order ? Number(sort_order) : 0,
      is_active: is_active !== undefined ? parseBoolean(is_active) : true,
      is_registration_open: registrationOpen,
      status: initialStatus,
      // حفظ معرف واسم منشئ البرنامج (سواء كان مديراً أو مدرباً) ما لم يُحدد مدرب آخر
      trainer_id: req.body.trainer_id || req.user._id,
      trainer_name: req.body.trainer_name || req.user.full_name || req.user.name || '',
      created_by: req.user._id,
      created_by_role: isAdmin ? 'admin' : 'trainer',
      location: location || '',
      date: date || '',
      time: time || '',
      capacity: capacity ? Number(capacity) : 30,
      meeting_url: meeting_url || '',
      duration: duration || '',
      outcomes: parseArray(outcomes),
      requirements: parseArray(requirements),
      honors: parseArray(honors),
      sections: []
    });

    await newProgram.save();

    res.status(201).json({
      message: isAdmin ? 'تم إنشاء البرنامج ونشره بنجاح' : 'تم تقديم البرنامج وبانتظار موافقة المدير',
      data: newProgram
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء إنشاء البرنامج' });
  }
};

// 6. تحديث البرنامج (كل مستخدم - مدير أو مدرب - يحدث برامجه الخاصة فقط)
export const updateProgram = async (req, res) => {
  try {
    const program = await Program.findById(req.params.id);
    if (!program) {
      return res.status(404).json({ message: 'البرنامج غير موجود' });
    }

    // التحقق أن المستخدم الحالي هو صاحب البرنامج (سواء كان مديراً أو مدرباً)
    const isOwner = program.trainer_id && program.trainer_id.toString() === req.user._id.toString();

    if (!isOwner) {
      return res.status(403).json({ message: 'غير مصرح لك بتعديل هذا البرنامج، يمكنك تعديل برامجك الخاصة فقط.' });
    }

    if (req.file) {
      program.image_url = await uploadToCloudinary(req.file.buffer, 'image');
    }

    const parseArray = (input) => {
      if (Array.isArray(input)) return input;
      if (typeof input === 'string') return input.split('\n').filter(Boolean);
      return undefined;
    };

    program.title = req.body.title !== undefined ? req.body.title.trim() : program.title;
    program.type = req.body.type || program.type;
    program.modality = req.body.modality || program.modality;
    program.description = req.body.description !== undefined ? req.body.description.trim() : program.description;
    program.price = req.body.price !== undefined ? Number(req.body.price) : program.price;
    program.currency = req.body.currency || program.currency;
    program.audience = req.body.audience !== undefined ? req.body.audience : program.audience;
    program.sort_order = req.body.sort_order !== undefined ? Number(req.body.sort_order) : program.sort_order;
    program.is_active = req.body.is_active !== undefined ? parseBoolean(req.body.is_active) : program.is_active;

    // المدير فقط يمكنه فتح أو إغلاق التسجيل في البرنامج الذي أنشأه (المدرب لا يملك هذا الحق وتبقى برامجه مفتوحة افتراضياً)
    if (req.body.is_registration_open !== undefined) {
      if (!isAdminOwnProgram(program, req.user)) {
        return res.status(403).json({
          message: 'غير مصرح لك بتغيير حالة التسجيل. التحكم في التسجيل متاح للمدير على البرامج التي أنشأها فقط.'
        });
      }
      program.is_registration_open = parseBoolean(req.body.is_registration_open);
    }

    program.location = req.body.location !== undefined ? req.body.location : program.location;
    program.date = req.body.date !== undefined ? req.body.date : program.date;
    program.time = req.body.time !== undefined ? req.body.time : program.time;
    program.capacity = req.body.capacity !== undefined ? Number(req.body.capacity) : program.capacity;
    program.meeting_url = req.body.meeting_url !== undefined ? req.body.meeting_url : program.meeting_url;
    program.duration = req.body.duration !== undefined ? req.body.duration : program.duration;

    if (req.body.outcomes !== undefined) program.outcomes = parseArray(req.body.outcomes);
    if (req.body.requirements !== undefined) program.requirements = parseArray(req.body.requirements);
    if (req.body.honors !== undefined) program.honors = parseArray(req.body.honors);

    // إذا قام المدرب (غير المدير) بالتعديل بعد الرفض، يعود البرنامج إلى حالة الانتظار
    const isAdmin = req.user.role === 'admin';
    if (!isAdmin && (program.status === 'مرفوض' || program.status === 'مسودة')) {
      program.status = 'قيد_الانتظار';
      program.rejection_reason = '';
    }

    const updatedProgram = await program.save();
    res.status(200).json({ message: 'تم تحديث البرنامج بنجاح', data: updatedProgram });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء تحديث البرنامج' });
  }
};

// 6b. فتح أو إغلاق التسجيل لبرنامج أنشأه المدير فقط
export const toggleProgramRegistration = async (req, res) => {
  try {
    const program = await Program.findById(req.params.id);
    if (!program) {
      return res.status(404).json({ message: 'البرنامج غير موجود' });
    }

    if (!isAdminOwnProgram(program, req.user)) {
      return res.status(403).json({
        message: 'غير مصرح لك بالتحكم في التسجيل. هذه الصلاحية للمدير على البرامج التي أنشأها فقط.'
      });
    }

    if (req.body.is_registration_open !== undefined) {
      program.is_registration_open = parseBoolean(req.body.is_registration_open);
    } else {
      program.is_registration_open = !program.is_registration_open;
    }

    await program.save();
    res.status(200).json({
      message: program.is_registration_open
        ? 'تم فتح التسجيل في البرنامج بنجاح'
        : 'تم إغلاق التسجيل في البرنامج بنجاح',
      is_registration_open: program.is_registration_open,
      data: program
    });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء تحديث حالة التسجيل' });
  }
};

// 7. حذف البرنامج (المدير أو المدرب صاحب البرنامج)
export const deleteProgram = async (req, res) => {
  try {
    const program = await Program.findById(req.params.id);
    if (!program) {
      return res.status(404).json({ message: 'البرنامج غير موجود' });
    }

    const isAdmin = req.user.role === 'admin';
    const isOwner = program.trainer_id && program.trainer_id.toString() === req.user._id.toString();

    if (!isAdmin && !isOwner) {
      return res.status(403).json({ message: 'غير مصرح لك بحذف هذا البرنامج' });
    }

    await Program.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'تم حذف البرنامج بنجاح' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'خطأ أثناء حذف البرنامج' });
  }
};

// 8. إدارة حالة البرنامج بواسطة المدير
// - برامج الإدارة: publish (منشور) / unpublish (غير_منشور)
// - برامج المدربين: approve (معتمد وظاهر للطلاب = منشور) / reject (غير معتمد = مرفوض مع السبب)
export const manageProgramStatus = async (req, res) => {
  try {
    const { program_id, action, reason } = req.body;

    const program = await Program.findById(program_id);
    if (!program) {
      return res.status(404).json({ error: 'البرنامج غير موجود' });
    }

    const adminIds = await getAdminIds();
    const isAdminProgram = isAdminCreatedProgram(program, adminIds);

    const ADMIN_ACTIONS = ['publish', 'unpublish'];
    const TRAINER_ACTIONS = ['approve', 'reject'];

    if (![...ADMIN_ACTIONS, ...TRAINER_ACTIONS].includes(action)) {
      return res.status(400).json({ error: 'إجراء غير صالح' });
    }
    if (isAdminProgram && !ADMIN_ACTIONS.includes(action)) {
      return res.status(400).json({ error: 'برامج الإدارة تُنشر أو يُلغى نشرها فقط.' });
    }
    if (!isAdminProgram && !TRAINER_ACTIONS.includes(action)) {
      return res.status(400).json({ error: 'برامج المدربين تُعتمد أو يُلغى اعتمادها فقط.' });
    }

    let titleNotif = '';
    let bodyNotif = '';

    if (action === 'publish') {
      program.status = 'منشور';
    } else if (action === 'unpublish') {
      program.status = 'غير_منشور';
    } else if (action === 'approve') {
      // الاعتماد يجعل برنامج المدرب ظاهراً للطلاب مباشرة
      program.status = 'منشور';
      program.rejection_reason = '';
      titleNotif = 'تم اعتماد برنامجك';
      bodyNotif = `تم اعتماد برنامجك "${program.title}" وأصبح ظاهرًا للطلاب على المنصة.`;
    } else if (action === 'reject') {
      if (!reason || !String(reason).trim()) {
        return res.status(400).json({ error: 'يرجى تحديد سبب عدم الاعتماد' });
      }
      program.status = 'مرفوض';
      program.rejection_reason = String(reason).trim();
      titleNotif = 'لم يتم اعتماد برنامجك';
      bodyNotif = `لم يتم اعتماد برنامجك "${program.title}". السبب: ${program.rejection_reason}`;
    }

    await program.save();

    if (!isAdminProgram && program.trainer_id && titleNotif) {
      await Notification.create({
        user_id: program.trainer_id,
        user_name: program.trainer_name || '',
        title: titleNotif,
        body: bodyNotif,
        type: 'عام',
        link: '/trainer/programs'
      });
    }

    res.status(200).json({
      message: 'تم تحديث حالة البرنامج بنجاح',
      data: { ...program.toObject(), owner_type: isAdminProgram ? 'admin' : 'trainer' },
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'خطأ أثناء تحديث حالة البرنامج' });
  }
};

// 9. إضافة قسم جديد للبرنامج (مخصص للمدرب مالك البرنامج فقط - المدير للرؤية والتصفح فقط)
export const addSection = async (req, res) => {
  try {
    const program = await Program.findById(req.params.id);
    if (!program) return res.status(404).json({ message: 'البرنامج غير موجود' });

    // التحقق أن المستخدم هو المدرب المالك للبرنامج فقط (المدير ممنوع من الإضافة)
    const isOwner = program.trainer_id && program.trainer_id.toString() === req.user._id.toString();

    if (!isOwner) {
      return res.status(403).json({ message: 'عذراً، الإضافة مقتصرة على المدرب صاحب البرنامج فقط. المدير لديه صلاحية العرض والتصفح فقط.' });
    }

    const { title, order } = req.body;
    if (!title) return res.status(400).json({ message: 'عنوان القسم مطلوب' });

    program.sections.push({
      title: title.trim(),
      order: order ? Number(order) : program.sections.length + 1,
      lectures: []
    });

    await program.save();
    res.status(201).json(program.sections);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 10. إضافة درس/محاضرة لقسم (مخصص للمدرب مالك البرنامج فقط - المدير للرؤية والتصفح فقط)
export const addLecture = async (req, res) => {
  try {
    const program = await Program.findById(req.params.id);
    if (!program) return res.status(404).json({ message: 'البرنامج غير موجود' });

    // التحقق أن المستخدم هو المدرب المالك للبرنامج فقط (المدير ممنوع من الإضافة)
    const isOwner = program.trainer_id && program.trainer_id.toString() === req.user._id.toString();

    if (!isOwner) {
      return res.status(403).json({ message: 'عذراً، إضافة المحاضرات مقتصرة على المدرب صاحب البرنامج فقط.' });
    }

    const section = program.sections.id(req.params.sectionId);
    if (!section) return res.status(404).json({ message: 'القسم غير موجود' });

    const { title, type, duration, is_preview, content, order } = req.body;

    let mediaUrl = '';
    let fileName = '';

    if (req.file) {
      let resourceType = 'raw';
      if (type === 'فيديو') resourceType = 'video';
      else if (type === 'صورة') resourceType = 'image';

      mediaUrl = await uploadToCloudinary(req.file.buffer, resourceType);
      fileName = req.file.originalname;
    }

    section.lectures.push({
      title: title ? title.trim() : 'درس جديد',
      type: type || 'فيديو',
      media_url: mediaUrl,
      file_name: fileName,
      content: type === 'نص' ? content : '',
      duration: duration || '0:00',
      is_preview: is_preview === 'true' || is_preview === true,
      order: order ? Number(order) : section.lectures.length + 1
    });

    await program.save();
    res.status(201).json(section);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};