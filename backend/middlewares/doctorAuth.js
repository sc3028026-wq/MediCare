import jwt from "jsonwebtoken";
import Doctor from "../models/Doctor.js";

export default async function doctorAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Doctor not authorized, token missing",
    });
  }

  const token = authHeader.split(" ")[1];
  const JWT_SECRET = process.env.JWT_SECRET;

  if (!JWT_SECRET) {
    console.error("JWT_SECRET is missing from environment variables");

    return res.status(500).json({
      success: false,
      message: "Server configuration error",
    });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (payload.role !== "doctor" || !payload.id) {
      return res.status(403).json({
        success: false,
        message: "Doctor not authorized, invalid role",
      });
    }

    const doctor = await Doctor.findById(payload.id).select("-password");

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    req.doctor = doctor;

    return next();
  } catch (error) {
    console.error("Doctor JWT verification failed:", error.message);

    return res.status(401).json({
      success: false,
      message: "Token invalid or missing or expired",
    });
  }
}