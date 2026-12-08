import Service from "../models/Service.js";
import {
  uploadToCloudinary,
  deleteFromCloudinary,
} from "../utils/cloudinary.js";

// Parse array fields safely
const parseJsonArrayField = (field) => {
  if (!field) return [];

  if (Array.isArray(field)) return field;

  if (typeof field === "string") {
    try {
      const parsed = JSON.parse(field);

      if (Array.isArray(parsed)) return parsed;
      return typeof parsed === "string" ? [parsed] : [];
    } catch {
      return field
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  return [];
};

// Convert date-time slot strings into a date-wise map
function normalizeSlotsToMap(slotStrings = []) {
  const map = {};

  slotStrings.forEach((raw) => {
    if (typeof raw !== "string") return;

    const match = raw.match(
      /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s*•\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i
    );

    if (!match) {
      map.unspecified = map.unspecified || [];
      map.unspecified.push(raw);
      return;
    }

    const [, day, monShort, year, hour, minute, ampm] = match;

    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];

    const monthIndex = months.findIndex(
      (month) => month.toLowerCase() === monShort.toLowerCase()
    );

    if (monthIndex === -1) {
      map.unspecified = map.unspecified || [];
      map.unspecified.push(raw);
      return;
    }

    const month = String(monthIndex + 1).padStart(2, "0");
    const date = String(Number(day)).padStart(2, "0");
    const dateKey = `${year}-${month}-${date}`;

    const timeString = `${String(Number(hour)).padStart(2, "0")}:${minute} ${ampm.toUpperCase()}`;

    map[dateKey] = map[dateKey] || [];
    map[dateKey].push(timeString);
  });

  return map;
}

// Convert price into a number
const sanitizePrice = (value) => {
  const price = Number(String(value ?? "0").replace(/[^\d.-]/g, ""));
  return Number.isFinite(price) ? price : 0;
};

// Parse availability
const parseAvailability = (value) => {
  if (typeof value === "boolean") return value;

  const normalized = String(value ?? "available").toLowerCase().trim();

  return ["available", "true", "1", "yes"].includes(normalized);
};

// Create a service
export async function createService(req, res) {
  try {
    const body = req.body || {};

    const instructions = parseJsonArrayField(body.instructions);
    const rawSlots = parseJsonArrayField(body.slots);
    const slots = normalizeSlotsToMap(rawSlots);
    const numericPrice = sanitizePrice(body.price);
    const available = parseAvailability(body.availability);

    let imageUrl = null;
    let imagePublicId = null;

    if (req.file) {
      try {
        // Assumes the Cloudinary utility supports the configured Multer storage.
        const upload = await uploadToCloudinary(req.file.path, "services");

        imageUrl = upload?.secure_url || null;
        imagePublicId = upload?.public_id || null;
      } catch (error) {
        console.error("Cloudinary upload error:", error);
      }
    }

    const service = new Service({
      name: body.name,
      about: body.about || "",
      shortDescription: body.shortDescription || "",
      price: numericPrice,
      available,
      instructions,
      slots,
      imageUrl,
      imagePublicId,
    });

    const savedService = await service.save();

    return res.status(201).json({
      success: true,
      data: savedService,
      message: "Service Created",
    });
  } catch (error) {
    console.error("CreateService Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}

// Get all services
export async function getServices(req, res) {
  try {
    const services = await Service.find()
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: services,
    });
  } catch (error) {
    console.error("GetServices Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}

// Get a service by ID
export async function getServiceById(req, res) {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID",
      });
    }

    const service = await Service.findById(id).lean();

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Service Not Found",
      });
    }

    return res.status(200).json({
      success: true,
      data: service,
    });
  } catch (error) {
    console.error("GetServiceById Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}

// Update a service
export async function updateService(req, res) {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID",
      });
    }

    const existingService = await Service.findById(id);

    if (!existingService) {
      return res.status(404).json({
        success: false,
        message: "Service Not Found",
      });
    }

    const body = req.body || {};
    const updateData = {};

    if (body.name !== undefined) {
      updateData.name = body.name;
    }

    if (body.about !== undefined) {
      updateData.about = body.about;
    }

    if (body.shortDescription !== undefined) {
      updateData.shortDescription = body.shortDescription;
    }

    if (body.price !== undefined) {
      updateData.price = sanitizePrice(body.price);
    }

    if (body.availability !== undefined) {
      updateData.available = parseAvailability(body.availability);
    }

    if (body.instructions !== undefined) {
      updateData.instructions = parseJsonArrayField(body.instructions);
    }

    if (body.slots !== undefined) {
      updateData.slots = normalizeSlotsToMap(
        parseJsonArrayField(body.slots)
      );
    }

    if (req.file) {
      try {
        const upload = await uploadToCloudinary(req.file.path, "services");

        if (upload?.secure_url) {
          updateData.imageUrl = upload.secure_url;
          updateData.imagePublicId = upload.public_id || null;
        } else {
          return res.status(500).json({
            success: false,
            message: "Image upload failed",
          });
        }
      } catch (error) {
        console.error("Cloudinary upload error:", error);

        return res.status(500).json({
          success: false,
          message: "Image upload failed",
        });
      }
    }

    const updatedService = await Service.findByIdAndUpdate(
      id,
      { $set: updateData },
      {
        new: true,
        runValidators: true,
      }
    );

    // Delete the old image after the database update succeeds.
    if (
      req.file &&
      updateData.imagePublicId &&
      existingService.imagePublicId &&
      existingService.imagePublicId !== updateData.imagePublicId
    ) {
      try {
        await deleteFromCloudinary(existingService.imagePublicId);
      } catch (error) {
        console.warn(
          "Cloudinary old image deletion failed:",
          error?.message || error
        );
      }
    }

    return res.status(200).json({
      success: true,
      data: updatedService,
      message: "Service Updated",
    });
  } catch (error) {
    console.error("UpdateService Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}

// Delete a service
export async function deleteService(req, res) {
  try {
    const { id } = req.params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID",
      });
    }

    const existingService = await Service.findById(id);

    if (!existingService) {
      return res.status(404).json({
        success: false,
        message: "Service Not Found",
      });
    }

    await existingService.deleteOne();

    if (existingService.imagePublicId) {
      try {
        await deleteFromCloudinary(existingService.imagePublicId);
      } catch (error) {
        console.warn(
          "Cloudinary image deletion failed:",
          error?.message || error
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Service Deleted",
    });
  } catch (error) {
    console.error("DeleteService Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
}