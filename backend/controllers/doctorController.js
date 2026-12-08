import Doctor from "../models/Doctor.js";
import {
  uploadToCloudinary,
  deleteFromCloudinary,
} from "../utils/cloudinary.js";
import jwt from "jsonwebtoken";

// Convert time string to minutes since midnight
const parseTimeToMinutes = (t = "") => {
  const [time = "0:00", ampm = ""] = (t || "").split(" ");
  const [hh = 0, mm = 0] = time.split(":").map(Number);

  let h = hh % 12;

  if ((ampm || "").toUpperCase() === "PM") h += 12;

  return h * 60 + (mm || 0);
};

// Deduplicate and sort schedule slots
function dedupeAndSortSchedule(schedule = {}) {
  const out = {};

  Object.entries(schedule).forEach(([date, slots]) => {
    if (!Array.isArray(slots)) return;

    const uniq = Array.from(new Set(slots));

    uniq.sort(
      (a, b) => parseTimeToMinutes(a) - parseTimeToMinutes(b)
    );

    out[date] = uniq;
  });

  return out;
}

// Parse and normalize schedule input
function parseScheduleInput(s) {
  if (!s) return {};

  if (typeof s === "string") {
    try {
      s = JSON.parse(s);
    } catch {
      return {};
    }
  }

  return dedupeAndSortSchedule(s || {});
}

// Normalize doctor data for the client
function normalizeDocForClient(raw = {}) {
  const doc = { ...raw };

  if (doc.schedule && typeof doc.schedule.forEach === "function") {
    const obj = {};

    doc.schedule.forEach((val, key) => {
      obj[key] = Array.isArray(val) ? val : [];
    });

    doc.schedule = obj;
  } else if (
    !doc.schedule ||
    typeof doc.schedule !== "object" ||
    Array.isArray(doc.schedule)
  ) {
    doc.schedule = {};
  }

  doc.availability =
    doc.availability === undefined ? "Available" : doc.availability;

  doc.patients = doc.patients ?? "";
  doc.rating = doc.rating ?? 0;
  doc.fee = doc.fee ?? doc.fees ?? 0;

  delete doc.password;
  delete doc.__v;

  return doc;
}

// Get appointment statistics for a doctor
async function getDoctorAppointmentStats(doctorId) {
  const result = await Doctor.aggregate([
    {
      $match: {
        _id: doctorId,
      },
    },
    {
      $lookup: {
        from: "appointments",
        localField: "_id",
        foreignField: "doctorId",
        as: "appointments",
      },
    },
    {
      $addFields: {
        appointmentsTotal: {
          $size: "$appointments",
        },
        appointmentsCompleted: {
          $size: {
            $filter: {
              input: "$appointments",
              as: "a",
              cond: {
                $in: ["$$a.status", ["Confirmed", "Completed"]],
              },
            },
          },
        },
        appointmentsCanceled: {
          $size: {
            $filter: {
              input: "$appointments",
              as: "a",
              cond: {
                $eq: ["$$a.status", "Canceled"],
              },
            },
          },
        },
        earnings: {
          $sum: {
            $map: {
              input: {
                $filter: {
                  input: "$appointments",
                  as: "a",
                  cond: {
                    $in: ["$$a.status", ["Confirmed", "Completed"]],
                  },
                },
              },
              as: "p",
              in: {
                $ifNull: ["$$p.fees", 0],
              },
            },
          },
        },
      },
    },
    {
      $project: {
        appointments: 0,
        password: 0,
        email: 0,
        imagePublicId: 0,
        __v: 0,
      },
    },
  ]);

  return result[0] || null;
}

// Create a new doctor
export async function createDoctor(req, res) {
  try {
    const body = req.body || {};

    if (!body.email || !body.password || !body.name) {
      return res.status(400).json({
        success: false,
        message:
          "Missing required fields: email, password, and name are required.",
      });
    }

    const emailLC = body.email.trim().toLowerCase();

    const existingDoctor = await Doctor.findOne({
      email: emailLC,
    });

    if (existingDoctor) {
      return res.status(409).json({
        success: false,
        message: "A doctor with this email already exists.",
      });
    }

    let imageUrl = body.imageUrl || null;
    let imagePublicId = body.imagePublicId || null;

    if (req.file?.path) {
      const uploaded = await uploadToCloudinary(
        req.file.path,
        "doctors"
      );

      imageUrl =
        uploaded?.secure_url || uploaded?.url || imageUrl;

      imagePublicId =
        uploaded?.public_id ||
        uploaded?.publicId ||
        imagePublicId;
    }

    const schedule = parseScheduleInput(body.schedule);

    const doc = new Doctor({
      email: emailLC,
      password: body.password,
      name: body.name,
      specialization: body.specialization || "",
      imageUrl,
      imagePublicId,
      availability: body.availability || "Available",
      experience: body.experience || "",
      qualifications: body.qualifications || "",
      location: body.location || "",
      about: body.about || "",
      fee: body.fee !== undefined ? Number(body.fee) : 0,
      schedule,
      success: body.success || "",
      patients: body.patients || "",
      rating: body.rating !== undefined ? Number(body.rating) : 0,
    });

    await doc.save();

    const secret = process.env.JWT_SECRET;

    if (!secret) {
      console.error("JWT_SECRET is not defined.");
      return res.status(500).json({
        success: false,
        message: "Server configuration error.",
      });
    }

    const token = jwt.sign(
      {
        id: doc._id.toString(),
        email: doc.email,
        role: "doctor",
      },
      secret,
      { expiresIn: "7d" }
    );

    const out = normalizeDocForClient(doc.toObject());

    return res.status(201).json({
      success: true,
      message: "Doctor created successfully.",
      data: {
        ...out,
        token,
      },
    });
  } catch (error) {
    console.error("Error creating doctor:", error);

    return res.status(500).json({
      success: false,
      message: "An error occurred while creating the doctor.",
      error: error.message || "Internal Server Error",
    });
  }
}

// Get all doctors
export const getDoctors = async (req, res) => {
  try {
    const {
      q = "",
      limit: limitRaw = 200,
      page: pageRaw = 1,
    } = req.query;

    const limit = Math.min(
      500,
      Math.max(1, parseInt(limitRaw, 10) || 200)
    );

    const page = Math.max(
      1,
      parseInt(pageRaw, 10) || 1
    );

    const skip = (page - 1) * limit;
    const match = {};

    if (q && typeof q === "string" && q.trim()) {
      const searchRegex = new RegExp(
        q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      match.$or = [
        { name: searchRegex },
        { specialization: searchRegex },
        { speciality: searchRegex },
      ];
    }

    const [docs, total] = await Promise.all([
      Doctor.aggregate([
        {
          $match: match,
        },
        {
          $lookup: {
            from: "appointments",
            localField: "_id",
            foreignField: "doctorId",
            as: "appointments",
          },
        },
        {
          $addFields: {
            appointmentsTotal: {
              $size: "$appointments",
            },
            appointmentsCompleted: {
              $size: {
                $filter: {
                  input: "$appointments",
                  as: "a",
                  cond: {
                    $in: [
                      "$$a.status",
                      ["Confirmed", "Completed"],
                    ],
                  },
                },
              },
            },
            appointmentsCanceled: {
              $size: {
                $filter: {
                  input: "$appointments",
                  as: "a",
                  cond: {
                    $eq: ["$$a.status", "Canceled"],
                  },
                },
              },
            },
            earnings: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: "$appointments",
                      as: "a",
                      cond: {
                        $in: [
                          "$$a.status",
                          ["Confirmed", "Completed"],
                        ],
                      },
                    },
                  },
                  as: "p",
                  in: {
                    $ifNull: ["$$p.fees", 0],
                  },
                },
              },
            },
          },
        },
        {
          $project: {
            appointments: 0,
            password: 0,
            email: 0,
            imagePublicId: 0,
            __v: 0,
          },
        },
        {
          $sort: {
            name: 1,
          },
        },
        {
          $skip: skip,
        },
        {
          $limit: limit,
        },
      ]),
      Doctor.countDocuments(match),
    ]);

    const normalized = docs.map((doctor) => {
      const doc = normalizeDocForClient(doctor);

      return {
        _id: doc._id,
        id: doc._id,
        name: doc.name || "",
        specialization:
          doc.specialization || doc.speciality || "",
        fee: doc.fee ?? doc.fees ?? doc.consultationFee ?? 0,
        imageUrl:
          doc.imageUrl || doc.image || doc.avatar || null,
        appointmentsTotal: doc.appointmentsTotal || 0,
        appointmentsCompleted:
          doc.appointmentsCompleted || 0,
        appointmentsCanceled:
          doc.appointmentsCanceled || 0,
        earnings: doc.earnings || 0,
        availability: doc.availability ?? "Available",
        schedule: doc.schedule || {},
        patients: doc.patients ?? "",
        rating: doc.rating ?? 0,
        about: doc.about ?? "",
        experience: doc.experience ?? "",
        qualifications: doc.qualifications ?? "",
        location: doc.location ?? "",
        success: doc.success ?? "",
      };
    });

    return res.json({
      success: true,
      data: normalized,
      doctors: normalized,
      meta: {
        page,
        limit,
        total,
      },
    });
  } catch (err) {
    console.error("getDoctors:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// Get a single doctor by ID
export async function getDoctorById(req, res) {
  try {
    const { id } = req.params;

    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID",
      });
    }

    const doc = await Doctor.findById(id)
      .select("-password -__v")
      .lean();

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found.",
      });
    }

    const doctor = normalizeDocForClient(doc);

    return res.status(200).json({
      success: true,
      data: doctor,
    });
  } catch (error) {
    console.error("getDoctorById:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
}

// Update a doctor
export async function updateDoctor(req, res) {
  try {
    const { id } = req.params;
    const body = req.body || {};

    if (!req.doctor || String(req.doctor._id || req.doctor.id) !== String(id)) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this doctor",
      });
    }

    const existing = await Doctor.findById(id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    if (req.file?.path) {
      const uploaded = await uploadToCloudinary(
        req.file.path,
        "doctors"
      );

      if (uploaded) {
        const previousPublicId = existing.imagePublicId;

        existing.imageUrl =
          uploaded.secure_url ||
          uploaded.url ||
          existing.imageUrl;

        existing.imagePublicId =
          uploaded.public_id ||
          uploaded.publicId ||
          existing.imagePublicId;

        if (
          previousPublicId &&
          previousPublicId !== existing.imagePublicId
        ) {
          deleteFromCloudinary(previousPublicId).catch((error) =>
            console.warn(
              "deleteFromCloudinary warning:",
              error?.message || error
            )
          );
        }
      }
    } else if (body.imageUrl) {
      existing.imageUrl = body.imageUrl;
    }

    if (body.schedule !== undefined) {
      existing.schedule = parseScheduleInput(body.schedule);
    }

    const updatable = [
      "name",
      "specialization",
      "experience",
      "qualifications",
      "location",
      "about",
      "fee",
      "availability",
      "success",
      "patients",
      "rating",
    ];

    updatable.forEach((key) => {
      if (body[key] !== undefined) {
        existing[key] = body[key];
      }
    });

    if (body.email && body.email !== existing.email) {
      const email = body.email.trim().toLowerCase();
      const other = await Doctor.findOne({ email });

      if (other && other._id.toString() !== id) {
        return res.status(409).json({
          success: false,
          message: "Email already in use",
        });
      }

      existing.email = email;
    }

    if (body.password) {
      existing.password = body.password;
    }

    await existing.save();

    const out = normalizeDocForClient(existing.toObject());

    return res.json({
      success: true,
      data: out,
    });
  } catch (err) {
    console.error("updateDoctor error:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
}

// Delete a doctor by ID
export async function deleteDoctor(req, res) {
  try {
    const { id } = req.params;

    if (!id || !/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID",
      });
    }

    const existing = await Doctor.findById(id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    if (existing.imagePublicId) {
      try {
        await deleteFromCloudinary(existing.imagePublicId);
      } catch (error) {
        console.warn(
          "deleteFromCloudinary warning:",
          error?.message || error
        );
      }
    }

    await Doctor.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Doctor deleted successfully",
    });
  } catch (err) {
    console.error("deleteDoctor error:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
}

// Toggle doctor availability
export async function toggleDoctorAvailability(req, res) {
  try {
    const { id } = req.params;

    if (!req.doctor || String(req.doctor._id || req.doctor.id) !== String(id)) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this doctor",
      });
    }

    const doc = await Doctor.findById(id);

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    if (typeof doc.availability === "boolean") {
      doc.availability = !doc.availability;
    } else {
      doc.availability =
        doc.availability === "Available"
          ? "Unavailable"
          : "Available";
    }

    await doc.save();

    const out = normalizeDocForClient(doc.toObject());

    return res.json({
      success: true,
      data: out,
    });
  } catch (err) {
    console.error("toggleDoctorAvailability error:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
}

// Doctor Login
export async function doctorLogin(req, res) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const doc = await Doctor.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!doc || doc.password !== password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const secret = process.env.JWT_SECRET;

    if (!secret) {
      console.error("JWT_SECRET is missing");

      return res.status(500).json({
        success: false,
        message: "Server configuration error.",
      });
    }

    const token = jwt.sign(
      {
        id: doc._id.toString(),
        email: doc.email,
        role: "doctor",
      },
      secret,
      { expiresIn: "7d" }
    );

    const out = normalizeDocForClient(doc.toObject());

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: {
        ...out,
        token,
      },
    });
  } catch (err) {
    console.error("doctorLogin error:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
}