import express from "express";
import { clerkMiddleware, getAuth, requireAuth } from "@clerk/express";

import {
  cancelAppointment,
  confirmPayment,
  createAppointment,
  getAppointmentByPatient,
  getAppointments,
  getAppointmentsByDoctor,
  getRegisteredUserCount,
  getStats,
  updateAppointment,
} from "../controllers/appointmentController.js";

const appointmentRouter = express.Router();

const requireClerkApiAuth = (req, res, next) => {
  try {
    const auth = typeof req.auth === "function" ? req.auth() : getAuth(req);
    if (!auth?.userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Authentication required",
      });
    }
    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized: Invalid authentication",
      error: error.message,
    });
  }
};

// Public routes
appointmentRouter.get("/", getAppointments);
appointmentRouter.get("/confirm", confirmPayment);
appointmentRouter.get("/stats/summary", getStats);

appointmentRouter.post(
  "/",
  clerkMiddleware(),
  requireAuth(),
  createAppointment
);

// Protected route: Current patient's appointments
appointmentRouter.get(
  "/me",
  clerkMiddleware(),
  requireAuth(),
  getAppointmentByPatient
);

// Protected route: Doctor-specific appointments
appointmentRouter.get(
  "/doctor/:doctorId",
  getAppointmentsByDoctor
);

appointmentRouter.post(
  "/:id/cancel",
  cancelAppointment
);

appointmentRouter.get(
  "/patients/count",
  getRegisteredUserCount
);

appointmentRouter.put(
  "/:id",
  updateAppointment
);

export default appointmentRouter;