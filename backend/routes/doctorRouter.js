
import express from "express";
import multer from "multer";

import {
  createDoctor,
  getDoctors,
  getDoctorById,
  doctorLogin,
  updateDoctor,
  toggleDoctorAvailability,
  deleteDoctor,
} from "../controllers/doctorController.js";

import doctorAuth from "../middlewares/doctorAuth.js";
import { getAuth } from "@clerk/express";

const upload = multer({ dest: "temp/" });

const doctorRouter = express.Router();

// Clerk authentication
const adminAuth = (req, res, next) => {
  try {
    const auth = typeof req.auth === "function" ? req.auth() : getAuth(req);
    const userId = auth?.userId || getAuth(req)?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please sign in to continue.",
      });
    }

    return next();
  } catch (error) {
    console.error("Clerk authentication failed:", error.message);

    return res.status(401).json({
      success: false,
      message: "Authentication failed. Please sign in again.",
    });
  }
};

// Get all doctors
doctorRouter.get("/", getDoctors);

// Doctor login
doctorRouter.post("/login", doctorLogin);

// Get a single doctor by ID
doctorRouter.get("/:id", getDoctorById);

// Create a doctor
doctorRouter.post("/", upload.single("image"), createDoctor);

// Update doctor details
doctorRouter.put("/:id", doctorAuth, upload.single("image"), updateDoctor);

// Toggle doctor availability
doctorRouter.post(
  "/:id/toggle-availability",
  doctorAuth,
  toggleDoctorAvailability
);

// Delete doctor - Any authenticated Clerk user
doctorRouter.delete("/:id", adminAuth, deleteDoctor);

export default doctorRouter;
