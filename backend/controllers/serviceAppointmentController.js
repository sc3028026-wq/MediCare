
import mongoose from "mongoose";
import ServiceAppointment from "../models/serviceAppointment.js";
import Service from "../models/Service.js";
import Stripe from "stripe";
import { getAuth } from "@clerk/express";

const stripeKey = process.env.STRIPE_SECRET_KEY;
const stripe = stripeKey ? new Stripe(stripeKey) : null;

// Helpers
const safeNumber = (value) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
};

const parseTimeString = (timeString) => {
    if (typeof timeString !== "string") return null;

    const match = timeString.trim().match(
        /^(\d{1,2}):?(\d{2})?\s*(AM|PM)?$/i
    );

    if (!match) return null;

    let hour = Number(match[1]);
    const minute = Number(match[2] || 0);
    const ampm = match[3]?.toUpperCase();

    if (minute < 0 || minute > 59) return null;

    if (ampm) {
        if (hour < 1 || hour > 12) return null;
        return { hour, minute, ampm };
    }

    if (hour < 0 || hour > 23) return null;

    if (hour === 0) {
        return { hour: 12, minute, ampm: "AM" };
    }

    if (hour === 12) {
        return { hour: 12, minute, ampm: "PM" };
    }

    if (hour > 12) {
        return { hour: hour - 12, minute, ampm: "PM" };
    }

    return { hour, minute, ampm: "AM" };
};

const buildFrontendBase = (req) => {
    const configuredUrl = process.env.FRONTEND_URL;

    if (configuredUrl) {
        return configuredUrl.replace(/\/+$/, "");
    }

    const origin = req.get("origin");

    return origin ? origin.replace(/\/+$/, "") : null;
};

// Clerk authentication helper
const resolveClerkUserId = (req) => {
    try {
        const auth = getAuth(req);

        return auth?.userId || req.auth?.userId || null;
    } catch (error) {
        console.error("Clerk authentication error:", error.message);
        return null;
    }
};

const isValidDate = (date) => {
    if (typeof date !== "string") return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;

    const parsed = new Date(`${date}T00:00:00.000Z`);

    return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
    );
};

const validAppointmentTime = (hour, minute, ampm) => {
    return (
        Number.isInteger(hour) &&
        hour >= 1 &&
        hour <= 12 &&
        Number.isInteger(minute) &&
        minute >= 0 &&
        minute <= 59 &&
        ["AM", "PM"].includes(ampm)
    );
};

const getServiceImage = (service) => ({
    url:
        service?.imageUrl ||
        service?.image?.url ||
        service?.image ||
        service?.profileImage?.url ||
        "",
    publicId:
        service?.imagePublicId ||
        service?.image?.publicId ||
        service?.profileImage?.publicId ||
        "",
});

// Create a service appointment
export const createServiceAppointment = async (req, res) => {
    let appointmentId = null;

    try {
        const clerkUserId = resolveClerkUserId(req);

        if (!clerkUserId) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required.",
            });
        }

        const {
            serviceId,
            patientName,
            mobile,
            age,
            gender,
            date,
            time,
            hour,
            minute,
            ampm,
            paymentMethod = "Online",
            email,
            meta = {},
        } = req.body || {};

        if (!serviceId || !mongoose.isValidObjectId(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "A valid serviceId is required.",
            });
        }

        if (!patientName || !String(patientName).trim()) {
            return res.status(400).json({
                success: false,
                message: "Patient name is required.",
            });
        }

        if (!mobile || !String(mobile).trim()) {
            return res.status(400).json({
                success: false,
                message: "Mobile number is required.",
            });
        }

        if (!isValidDate(date)) {
            return res.status(400).json({
                success: false,
                message: "Date must be a valid YYYY-MM-DD date.",
            });
        }

        if (
            gender !== undefined &&
            !["", "Male", "Female", "Other"].includes(gender)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid gender.",
            });
        }

        let parsedTime;

        if (time) {
            parsedTime = parseTimeString(time);
        } else {
            const parsedHour = safeNumber(hour);
            const parsedMinute = safeNumber(minute);

            parsedTime = {
                hour: parsedHour,
                minute: parsedMinute,
                ampm,
            };
        }

        if (
            !parsedTime ||
            !validAppointmentTime(
                parsedTime.hour,
                parsedTime.minute,
                parsedTime.ampm
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Provide a valid time, such as 10:30 AM.",
            });
        }

        const parsedAge =
            age === undefined || age === null || age === ""
                ? undefined
                : safeNumber(age);

        if (
            parsedAge !== undefined &&
            (parsedAge === null ||
                parsedAge < 0 ||
                !Number.isInteger(parsedAge))
        ) {
            return res.status(400).json({
                success: false,
                message: "Age must be a non-negative integer.",
            });
        }

        if (!["Cash", "Online"].includes(paymentMethod)) {
            return res.status(400).json({
                success: false,
                message: "Payment method must be Cash or Online.",
            });
        }

        const service = await Service.findById(serviceId).lean();

        if (!service) {
            return res.status(404).json({
                success: false,
                message: "Service not found.",
            });
        }

        const servicePrice = safeNumber(service.price ?? service.fees);

        if (servicePrice === null || servicePrice < 0) {
            return res.status(400).json({
                success: false,
                message: "The service has an invalid price.",
            });
        }

        const serviceImage = getServiceImage(service);

        const existingAppointment = await ServiceAppointment.findOne({
            serviceId,
            createdBy: clerkUserId,
            date,
            hour: parsedTime.hour,
            minute: parsedTime.minute,
            ampm: parsedTime.ampm,
            status: { $ne: "Canceled" },
        }).lean();

        if (existingAppointment) {
            return res.status(409).json({
                success: false,
                message:
                    "You already have an appointment for this service at this date and time.",
            });
        }

        const appointmentData = {
            createdBy: clerkUserId,
            serviceId,
            serviceName: service.name || service.title || "Service",
            serviceImage,
            patientName: String(patientName).trim(),
            mobile: String(mobile).trim(),
            age: parsedAge,
            gender: gender || "",
            date,
            hour: parsedTime.hour,
            minute: parsedTime.minute,
            ampm: parsedTime.ampm,
            fees: servicePrice,
            status: "Pending",
            payment: {
                method: servicePrice === 0 ? "Cash" : paymentMethod,
                status: "Pending",
                amount: servicePrice,
                meta:
                    meta && typeof meta === "object" && !Array.isArray(meta)
                        ? meta
                        : {},
            },
        };

        if (servicePrice === 0) {
            const appointment = await ServiceAppointment.create({
                ...appointmentData,
                payment: {
                    ...appointmentData.payment,
                    status: "Paid",
                    amount: 0,
                    paidAt: new Date(),
                },
            });

            return res.status(201).json({
                success: true,
                appointment,
                checkoutUrl: null,
            });
        }

        if (paymentMethod === "Cash") {
            const appointment =
                await ServiceAppointment.create(appointmentData);

            return res.status(201).json({
                success: true,
                appointment,
                checkoutUrl: null,
            });
        }

        if (!stripe) {
            return res.status(500).json({
                success: false,
                message: "Stripe is not configured on the server.",
            });
        }

        const frontendBase = buildFrontendBase(req);

        if (!frontendBase) {
            return res.status(500).json({
                success: false,
                message: "Set FRONTEND_URL in the backend .env file.",
            });
        }

        const appointment =
            await ServiceAppointment.create(appointmentData);

        appointmentId = appointment._id;

        try {
            const session = await stripe.checkout.sessions.create({
                allowed_payment_method_types: ["card"],
                mode: "payment",
                customer_email: email || undefined,
                line_items: [
                    {
                        price_data: {
                            currency: "inr",
                            product_data: {
                                name: `Service: ${String(
                                    appointmentData.serviceName
                                ).slice(0, 100)}`,
                                description: `Appointment on ${date}, ${parsedTime.hour}:${String(
                                    parsedTime.minute
                                ).padStart(2, "0")} ${parsedTime.ampm}`,
                            },
                            unit_amount: Math.round(servicePrice * 100),
                        },
                        quantity: 1,
                    },
                ],
                success_url: `${frontendBase}/service-appointment/success?session_id={CHECKOUT_SESSION_ID}`,
                cancel_url: `${frontendBase}/service-appointment/cancel`,
                metadata: {
                    appointmentId: String(appointment._id),
                    serviceId: String(serviceId),
                    clerkUserId,
                },
            });

            appointment.payment.sessionId = session.id;
            await appointment.save();

            return res.status(201).json({
                success: true,
                appointment,
                checkoutUrl: session.url,
            });
        } catch (stripeError) {
            console.error("Stripe checkout error:", stripeError);

            await ServiceAppointment.findByIdAndDelete(appointmentId);
            appointmentId = null;

            return res.status(502).json({
                success: false,
                message: "Unable to create Stripe checkout session.",
            });
        }
    } catch (error) {
        console.error("createServiceAppointment error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create service appointment.",
        });
    }
};

// Confirm payment after verifying with Stripe
export const confirmServicePayment = async (req, res) => {
    try {
        const { session_id: sessionId } = req.query;

        if (!sessionId) {
            return res.status(400).json({
                success: false,
                message: "Stripe session ID is required.",
            });
        }

        if (!stripe) {
            return res.status(500).json({
                success: false,
                message: "Stripe is not configured.",
            });
        }

        const session = await stripe.checkout.sessions.retrieve(sessionId);

        if (session.payment_status !== "paid") {
            return res.status(400).json({
                success: false,
                message: "Payment has not been completed.",
            });
        }

        const appointmentId = session.metadata?.appointmentId;

        let appointment = await ServiceAppointment.findOne({
            "payment.sessionId": sessionId,
        });

        if (
            !appointment &&
            appointmentId &&
            mongoose.isValidObjectId(appointmentId)
        ) {
            appointment = await ServiceAppointment.findById(appointmentId);
        }

        if (!appointment) {
            return res.status(404).json({
                success: false,
                message: "Service appointment not found.",
            });
        }

        if (
            appointment.payment.sessionId &&
            appointment.payment.sessionId !== sessionId
        ) {
            return res.status(400).json({
                success: false,
                message: "Payment session does not match this appointment.",
            });
        }

        if (
            session.amount_total !== Math.round(appointment.payment.amount * 100) ||
            session.currency !== "inr"
        ) {
            return res.status(400).json({
                success: false,
                message: "Payment amount or currency does not match.",
            });
        }

        appointment.payment.status = "Paid";
        appointment.payment.providerId =
            typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id || "";

        appointment.payment.paidAt = new Date();

        if (appointment.status === "Pending") {
            appointment.status = "Confirmed";
        }

        await appointment.save();

        return res.json({
            success: true,
            appointment,
        });
    } catch (error) {
        console.error("confirmServicePayment error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to confirm payment.",
        });
    }
};

// Get all appointments
export const getServiceAppointments = async (req, res) => {
    try {
        const {
            serviceId,
            mobile,
            status,
            page: pageRaw = 1,
            limit: limitRaw = 50,
            search = "",
        } = req.query;

        const limit = Math.min(
            200,
            Math.max(1, parseInt(limitRaw, 10) || 50)
        );

        const page = Math.max(1, parseInt(pageRaw, 10) || 1);
        const filter = {};

        if (serviceId) {
            if (!mongoose.isValidObjectId(serviceId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid serviceId.",
                });
            }

            filter.serviceId = serviceId;
        }

        if (mobile) filter.mobile = String(mobile).trim();

        if (status) {
            const allowedStatuses = [
                "Pending",
                "Confirmed",
                "Rescheduled",
                "Completed",
                "Canceled",
            ];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid appointment status.",
                });
            }

            filter.status = status;
        }

        if (search) {
            const escapedSearch = String(search)
                .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
                .slice(0, 100);

            const regex = new RegExp(escapedSearch, "i");

            filter.$or = [
                { patientName: regex },
                { mobile: regex },
                { serviceName: regex },
            ];
        }

        const [appointments, total] = await Promise.all([
            ServiceAppointment.find(filter)
                .populate("serviceId", "name title image imageUrl")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),

            ServiceAppointment.countDocuments(filter),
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
        console.error("getServiceAppointments error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch appointments.",
        });
    }
};

// Get one appointment by ID
export const getServiceAppointmentById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid appointment ID.",
            });
        }

        const appointment = await ServiceAppointment.findById(id)
            .populate("serviceId", "name title image imageUrl")
            .lean();

        if (!appointment) {
            return res.status(404).json({
                success: false,
                message: "Appointment not found.",
            });
        }

        return res.json({
            success: true,
            data: appointment,
        });
    } catch (error) {
        console.error("getServiceAppointmentById error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch appointment.",
        });
    }
};

// Update appointment
export const updateServiceAppointment = async (req, res) => {
    try {
        const { id } = req.params;
        const body = req.body || {};

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid appointment ID.",
            });
        }

        const appointment = await ServiceAppointment.findById(id);

        if (!appointment) {
            return res.status(404).json({
                success: false,
                message: "Appointment not found.",
            });
        }

        const updates = {};

        if (body.status !== undefined) {
            const allowedStatuses = [
                "Pending",
                "Confirmed",
                "Rescheduled",
                "Completed",
                "Canceled",
            ];

            if (!allowedStatuses.includes(body.status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid appointment status.",
                });
            }

            updates.status = body.status;
        }

        if (body.rescheduledTo !== undefined) {
            const { date, time } = body.rescheduledTo || {};

            if (!date || !isValidDate(date) || !time) {
                return res.status(400).json({
                    success: false,
                    message: "Provide a valid rescheduled date and time.",
                });
            }

            const parsed = parseTimeString(String(time));

            if (
                !parsed ||
                !validAppointmentTime(
                    parsed.hour,
                    parsed.minute,
                    parsed.ampm
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid rescheduled time.",
                });
            }

            const conflict = await ServiceAppointment.findOne({
                _id: { $ne: id },
                serviceId: appointment.serviceId,
                date,
                hour: parsed.hour,
                minute: parsed.minute,
                ampm: parsed.ampm,
                status: { $nin: ["Canceled", "Completed"] },
            }).lean();

            if (conflict) {
                return res.status(409).json({
                    success: false,
                    message: "This service time slot is already booked.",
                });
            }

            updates.rescheduledTo = {
                date,
                hour: parsed.hour,
                minute: parsed.minute,
                ampm: parsed.ampm,
            };

            updates.date = date;
            updates.hour = parsed.hour;
            updates.minute = parsed.minute;
            updates.ampm = parsed.ampm;

            if (body.status === undefined) {
                updates.status = "Rescheduled";
            }
        }

        const updated = await ServiceAppointment.findByIdAndUpdate(
            id,
            { $set: updates },
            { new: true, runValidators: true }
        );

        return res.json({
            success: true,
            data: updated,
        });
    } catch (error) {
        console.error("updateServiceAppointment error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update appointment.",
        });
    }
};

// Cancel appointment
export const cancelServiceAppointment = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid appointment ID.",
            });
        }

        const appointment = await ServiceAppointment.findById(id);

        if (!appointment) {
            return res.status(404).json({
                success: false,
                message: "Appointment not found.",
            });
        }

        if (appointment.status === "Completed") {
            return res.status(400).json({
                success: false,
                message: "A completed appointment cannot be canceled.",
            });
        }

        if (appointment.status === "Canceled") {
            return res.json({
                success: true,
                data: appointment,
                message: "Appointment is already canceled.",
            });
        }

        appointment.status = "Canceled";

        await appointment.save();

        return res.json({
            success: true,
            data: appointment,
        });
    } catch (error) {
        console.error("cancelServiceAppointment error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to cancel appointment.",
        });
    }
};

// Appointment statistics
export const getServiceAppointmentStats = async (req, res) => {
    try {
        const services = await Service.aggregate([
            {
                $lookup: {
                    from: "serviceappointments",
                    localField: "_id",
                    foreignField: "serviceId",
                    as: "appointments",
                },
            },
            {
                $addFields: {
                    totalAppointments: {
                        $size: "$appointments",
                    },
                    completed: {
                        $size: {
                            $filter: {
                                input: "$appointments",
                                as: "appointment",
                                cond: {
                                    $eq: [
                                        "$$appointment.status",
                                        "Completed",
                                    ],
                                },
                            },
                        },
                    },
                    canceled: {
                        $size: {
                            $filter: {
                                input: "$appointments",
                                as: "appointment",
                                cond: {
                                    $eq: [
                                        "$$appointment.status",
                                        "Canceled",
                                    ],
                                },
                            },
                        },
                    },
                },
            },
            {
                $addFields: {
                    earning: {
                        $multiply: [
                            "$completed",
                            { $ifNull: ["$price", 0] },
                        ],
                    },
                },
            },
            {
                $project: {
                    name: { $ifNull: ["$name", "$title"] },
                    price: 1,
                    image: "$imageUrl",
                    totalAppointments: 1,
                    completed: 1,
                    canceled: 1,
                    earning: 1,
                },
            },
            {
                $sort: { name: 1 },
            },
        ]);

        return res.json({
            success: true,
            services,
            totalServices: services.length,
        });
    } catch (error) {
        console.error("getServiceAppointmentStats error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch appointment statistics.",
        });
    }
};

// Get appointments for the logged-in patient
export const getServiceAppointmentsByPatient = async (req, res) => {
    try {
        const clerkUserId = resolveClerkUserId(req);

        if (!clerkUserId) {
            console.error("Clerk userId missing in service appointments request");

            return res.status(401).json({
                success: false,
                message: "Authentication is required.",
            });
        }

        const page = Math.max(
            1,
            parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            100,
            Math.max(1, parseInt(req.query.limit, 10) || 50)
        );

        const [appointments, total] = await Promise.all([
            ServiceAppointment.find({ createdBy: clerkUserId })
                .populate("serviceId", "name title image imageUrl")
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),

            ServiceAppointment.countDocuments({
                createdBy: clerkUserId,
            }),
        ]);

        return res.json({
            success: true,
            data: appointments,
            meta: {
                page,
                limit,
                total,
                count: appointments.length,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        console.error("getServiceAppointmentsByPatient error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch patient appointments.",
        });
    }
};

export default {
    createServiceAppointment,
    confirmServicePayment,
    getServiceAppointments,
    getServiceAppointmentById,
    updateServiceAppointment,
    cancelServiceAppointment,
    getServiceAppointmentStats,
    getServiceAppointmentsByPatient,
};
