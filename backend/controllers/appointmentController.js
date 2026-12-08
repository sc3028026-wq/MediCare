
import mongoose from "mongoose";
import Appointment from "../models/Appointment.js";
import Doctor from "../models/Doctor.js";
import dotenv from "dotenv";
import Stripe from "stripe";
import { getAuth, clerkClient } from "@clerk/express";

dotenv.config();

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;
const FRONTEND_URL = process.env.FRONTEND_URL;
const MAJOR_ADMIN_ID = process.env.MAJOR_ADMIN_ID || null;

const stripe = STRIPE_KEY
  ? new Stripe(STRIPE_KEY, { apiVersion: "2023-10-16" })
  : null;

// Helpers
const safeNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const resolveClerkUserId = (req) => {
  try {
    return (
      req.auth?.userId ||
      req.auth?.user_id ||
      req.user?.id ||
      getAuth(req)?.userId ||
      null
    );
  } catch {
    return null;
  }
};

const buildFrontendBase = (req) => {
  const configuredUrl = FRONTEND_URL?.trim();

  if (configuredUrl) return configuredUrl.replace(/\/+$/, "");

  const origin = req.get("origin");
  return origin ? origin.replace(/\/+$/, "") : null;
};

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

const isValidTime = (value) =>
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(value));

const isValidObjectId = (value) =>
  mongoose.Types.ObjectId.isValid(value);

const sendServerError = (res, message = "Server error") =>
  res.status(500).json({ success: false, message });

const appointmentPopulate = {
  path: "doctorId",
  select: "name specialization speciality owner imageUrl image",
};

// Get appointments
export const getAppointments = async (req, res) => {
  try {
    const {
      doctorId,
      mobile,
      status,
      search = "",
      limit: limitRaw = 50,
      page: pageRaw = 1,
      patientClerkId,
      createdBy,
    } = req.query;

    const limit = Math.min(200, Math.max(1, parseInt(limitRaw, 10) || 50));
    const page = Math.max(1, parseInt(pageRaw, 10) || 1);
    const skip = (page - 1) * limit;
    const filter = {};

    if (doctorId) {
      if (!isValidObjectId(doctorId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid doctor ID",
        });
      }

      filter.doctorId = doctorId;
    }

    if (mobile) filter.mobile = mobile;
    if (status) filter.status = status;
    if (patientClerkId) filter.createdBy = patientClerkId;
    if (createdBy) filter.createdBy = createdBy;

    if (search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [
        { patientName: regex },
        { mobile: regex },
        { notes: regex },
      ];
    }

    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate(appointmentPopulate)
        .lean(),
      Appointment.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      appointments,
      meta: {
        page,
        limit,
        total,
        count: appointments.length,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GetAppointments Error:", error);
    return sendServerError(res);
  }
};

// Get current patient's appointments
export const getAppointmentByPatient = async (req, res) => {
  try {
    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const filter = { createdBy: clerkUserId };

    if (req.query.mobile) filter.mobile = req.query.mobile;

    const appointments = await Appointment.find(filter)
      .sort({ date: 1, time: 1, createdAt: -1 })
      .populate(appointmentPopulate)
      .lean();

    return res.json({ success: true, appointments });
  } catch (error) {
    console.error("GetAppointmentByPatient Error:", error);
    return sendServerError(res);
  }
};

// Create appointment
export const createAppointment = async (req, res) => {
  try {
    const {
      doctorId,
      patientName,
      mobile,
      age,
      gender = "",
      date,
      time,
      fee,
      fees,
      notes = "",
      email,
      paymentMethod = "Cash",
    } = req.body || {};

    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication is required",
      });
    }

    if (
      !doctorId ||
      !patientName?.trim() ||
      !mobile?.trim() ||
      !date ||
      !time
    ) {
      return res.status(400).json({
        success: false,
        message: "Doctor, patient name, mobile, date and time are required",
      });
    }

    if (!isValidObjectId(doctorId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor ID",
      });
    }

    if (!isValidDate(date) || !isValidTime(time)) {
      return res.status(400).json({
        success: false,
        message: "Date must be YYYY-MM-DD and time must be HH:mm",
      });
    }

    if (!["Cash", "Online"].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Payment method must be Cash or Online",
      });
    }

    if (
      age !== undefined &&
      age !== "" &&
      (!Number.isFinite(Number(age)) ||
        Number(age) < 0 ||
        Number(age) > 150)
    ) {
      return res.status(400).json({
        success: false,
        message: "Age must be between 0 and 150",
      });
    }

    const numericFee = safeNumber(fee ?? fees ?? 0);

    if (numericFee === null || numericFee < 0) {
      return res.status(400).json({
        success: false,
        message: "Fee must be a valid non-negative number",
      });
    }

    const doctor = await Doctor.findById(doctorId).lean();

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    const existingBooking = await Appointment.findOne({
      doctorId,
      createdBy: clerkUserId,
      date: String(date),
      time: String(time),
      status: { $nin: ["Canceled"] },
    }).lean();

    if (existingBooking) {
      return res.status(409).json({
        success: false,
        message:
          "You already have an appointment with this doctor at the selected slot",
      });
    }

    const doctorName = String(doctor.name || "").trim();
    const speciality = String(
      doctor.specialization || doctor.speciality || ""
    ).trim();

    const doctorImage = {
      url: String(
        doctor.imageUrl ||
          doctor.image ||
          doctor.profileImage?.url ||
          ""
      ),
      publicId: String(
        doctor.imagePublicId ||
          doctor.profileImage?.publicId ||
          ""
      ),
    };

    const resolvedOwner =
      doctor.owner || MAJOR_ADMIN_ID || String(doctor._id);

    const base = {
      owner: String(resolvedOwner),
      createdBy: clerkUserId,
      doctorId: doctor._id,
      doctorName,
      speciality,
      doctorImage,
      patientName: patientName.trim(),
      mobile: mobile.trim(),
      age: age === undefined || age === "" ? null : Number(age),
      gender,
      date: String(date),
      time: String(time),
      fees: numericFee,
      notes: String(notes || "").trim(),
      status: "Pending",
      payment: {
        method: paymentMethod,
        status: "Pending",
        amount: numericFee,
      },
      sessionId: null,
    };

    if (numericFee === 0) {
      const appointment = await Appointment.create({
        ...base,
        status: "Confirmed",
        payment: {
          method: paymentMethod,
          status: "Paid",
          amount: 0,
        },
        paidAt: new Date(),
      });

      return res.status(201).json({
        success: true,
        appointment,
        checkoutUrl: null,
      });
    }

    if (paymentMethod === "Cash") {
      const appointment = await Appointment.create(base);

      return res.status(201).json({
        success: true,
        appointment,
        checkoutUrl: null,
      });
    }

    if (!stripe) {
      return res.status(500).json({
        success: false,
        message: "Stripe is not configured on the server",
      });
    }

    const frontendBase = buildFrontendBase(req);

    if (!frontendBase) {
      return res.status(500).json({
        success: false,
        message: "Set FRONTEND_URL in the backend environment",
      });
    }

    const appointment = await Appointment.create(base);

    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        mode: "payment",
        customer_email: email || undefined,
        line_items: [
          {
            price_data: {
              currency: "inr",
              product_data: {
                name: `Appointment - ${patientName.trim().slice(0, 40)}`,
              },
              unit_amount: Math.round(numericFee * 100),
            },
            quantity: 1,
          },
        ],
        success_url: `${frontendBase}/appointment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${frontendBase}/appointment/cancel`,
        metadata: {
          appointmentId: String(appointment._id),
          doctorId: String(doctor._id),
          clerkUserId,
        },
      });

      appointment.sessionId = session.id;
      appointment.payment.providerId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : "";

      await appointment.save();

      return res.status(201).json({
        success: true,
        appointment,
        checkoutUrl: session.url,
      });
    } catch (stripeError) {
      await Appointment.findByIdAndDelete(appointment._id);
      console.error("Stripe create session error:", stripeError);

      return res.status(502).json({
        success: false,
        message: "Unable to create Stripe checkout session",
      });
    }
  } catch (error) {
    console.error("CreateAppointment Error:", error);
    return sendServerError(res);
  }
};

// Confirm online payment
export const confirmPayment = async (req, res) => {
  try {
    const sessionId = req.query.session_id;

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        message: "Stripe session ID is required",
      });
    }

    if (!stripe) {
      return res.status(500).json({
        success: false,
        message: "Stripe is not configured",
      });
    }

    const clerkUserId = resolveClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication is required",
      });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
      return res.status(400).json({
        success: false,
        message: "Payment has not been completed",
      });
    }

    const appointmentId = session.metadata?.appointmentId;

    if (!appointmentId || !isValidObjectId(appointmentId)) {
      return res.status(404).json({
        success: false,
        message: "Appointment reference not found in Stripe session",
      });
    }

    const appointment = await Appointment.findOne({
      _id: appointmentId,
      createdBy: clerkUserId,
      sessionId: session.id,
      "payment.method": "Online",
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found for this payment session",
      });
    }

    if (
      session.currency !== "inr" ||
      session.amount_total !== Math.round(appointment.fees * 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "Stripe payment amount does not match the appointment",
      });
    }

    appointment.payment.status = "Paid";
    appointment.payment.providerId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : "";
    appointment.status = "Confirmed";
    appointment.paidAt = appointment.paidAt || new Date();

    await appointment.save();

    return res.json({ success: true, appointment });
  } catch (error) {
    console.error("ConfirmPayment Error:", error);
    return sendServerError(res);
  }
};

// Update appointment
export const updateAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID",
      });
    }

    const appointment = await Appointment.findById(id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    if (["Completed", "Canceled"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Completed or canceled appointments cannot be changed",
      });
    }

    const update = {};
    const allowedStatuses = [
      "Pending",
      "Confirmed",
      "Completed",
      "Canceled",
      "Rescheduled",
    ];

    if (body.status !== undefined) {
      if (!allowedStatuses.includes(body.status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid appointment status",
        });
      }

      update.status = body.status;
    }

    if (body.notes !== undefined) {
      update.notes = String(body.notes || "").trim();
    }

    if (body.date !== undefined || body.time !== undefined) {
      const newDate = body.date ?? appointment.date;
      const newTime = body.time ?? appointment.time;

      if (!isValidDate(newDate) || !isValidTime(newTime)) {
        return res.status(400).json({
          success: false,
          message: "A valid date and time are required for rescheduling",
        });
      }

      const conflictingAppointment = await Appointment.findOne({
        _id: { $ne: appointment._id },
        doctorId: appointment.doctorId,
        date: String(newDate),
        time: String(newTime),
        status: { $nin: ["Canceled", "Completed"] },
      }).lean();

      if (conflictingAppointment) {
        return res.status(409).json({
          success: false,
          message: "This doctor already has an appointment at that time",
        });
      }

      update.date = String(newDate);
      update.time = String(newTime);
      update.status = "Rescheduled";
      update.rescheduledTo = {
        date: String(newDate),
        time: String(newTime),
      };
    }

    const updatedAppointment = await Appointment.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    )
      .populate(appointmentPopulate)
      .lean();

    return res.json({
      success: true,
      appointment: updatedAppointment,
    });
  } catch (error) {
    console.error("UpdateAppointment Error:", error);
    return sendServerError(res);
  }
};

// Cancel appointment
export const cancelAppointment = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID",
      });
    }

    const appointment = await Appointment.findById(id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    if (appointment.status === "Completed") {
      return res.status(400).json({
        success: false,
        message: "A completed appointment cannot be canceled",
      });
    }

    if (appointment.status === "Canceled") {
      return res.json({
        success: true,
        appointment,
        message: "Appointment is already canceled",
      });
    }

    appointment.status = "Canceled";
    await appointment.save();

    return res.json({ success: true, appointment });
  } catch (error) {
    console.error("CancelAppointment Error:", error);
    return sendServerError(res);
  }
};

// Dashboard statistics
export const getStats = async (req, res) => {
  try {
    const [total, paidAgg, recentLast7Days] = await Promise.all([
      Appointment.countDocuments(),
      Appointment.aggregate([
        { $match: { "payment.status": "Paid" } },
        { $group: { _id: null, total: { $sum: "$fees" } } },
      ]),
      Appointment.countDocuments({
        createdAt: {
          $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        },
      }),
    ]);

    return res.json({
      success: true,
      stats: {
        total,
        revenue: paidAgg[0]?.total || 0,
        recentLast7Days,
      },
    });
  } catch (error) {
    console.error("GetStats Error:", error);
    return sendServerError(res);
  }
};

// Get appointments by doctor
export const getAppointmentsByDoctor = async (req, res) => {
  try {
    const { doctorId } = req.params;

    if (!doctorId || !isValidObjectId(doctorId)) {
      return res.status(400).json({
        success: false,
        message: "A valid doctor ID is required",
      });
    }

    const {
      mobile,
      status,
      search = "",
      limit: limitRaw = 50,
      page: pageRaw = 1,
    } = req.query;

    const limit = Math.min(200, Math.max(1, parseInt(limitRaw, 10) || 50));
    const page = Math.max(1, parseInt(pageRaw, 10) || 1);
    const skip = (page - 1) * limit;
    const filter = { doctorId };

    if (mobile) filter.mobile = mobile;
    if (status) filter.status = status;

    if (search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [
        { patientName: regex },
        { mobile: regex },
        { notes: regex },
      ];
    }

    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate(appointmentPopulate)
        .lean(),
      Appointment.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      appointments,
      meta: {
        page,
        limit,
        total,
        count: appointments.length,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GetAppointmentsByDoctor Error:", error);
    return sendServerError(res);
  }
};

// Get registered user count from Clerk
export async function getRegisteredUserCount(req, res) {
  try {
    const client =
      typeof clerkClient === "function"
        ? await clerkClient()
        : clerkClient;

    let totalUsers;

    if (typeof client?.users?.getCount === "function") {
      totalUsers = await client.users.getCount();
    } else if (typeof client?.users?.getUserList === "function") {
      const result = await client.users.getUserList({ limit: 1 });
      totalUsers = result?.totalCount;
    } else {
      throw new Error(
        "Clerk users count methods are not available in this SDK"
      );
    }

    if (!Number.isFinite(Number(totalUsers))) {
      throw new Error("Clerk returned an invalid user count");
    }

    return res.status(200).json({
      success: true,
      totalUsers: Number(totalUsers),
    });
  } catch (error) {
    console.error("GetRegisteredUserCount Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch registered user count",
      error: error.message,
    });
  }
}

export default {
  getAppointments,
  getAppointmentByPatient,
  createAppointment,
  confirmPayment,
  updateAppointment,
  cancelAppointment,
  getStats,
  getAppointmentsByDoctor,
  getRegisteredUserCount,
};
