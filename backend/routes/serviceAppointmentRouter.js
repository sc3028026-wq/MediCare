import express from "express";
import { clerkMiddleware, requireAuth } from "@clerk/express";

import {
    createServiceAppointment,
    confirmServicePayment,
    getServiceAppointments,
    getServiceAppointmentById,
    updateServiceAppointment,
    cancelServiceAppointment,
    getServiceAppointmentStats,
    getServiceAppointmentsByPatient,
} from "../controllers/serviceAppointmentController.js";

const serviceAppointmentRouter = express.Router();

serviceAppointmentRouter.get("/", getServiceAppointments);
serviceAppointmentRouter.get("/confirm", confirmServicePayment);
serviceAppointmentRouter.get("/stats/summary", getServiceAppointmentStats);

serviceAppointmentRouter.post(
    "/",
    requireAuth(),
    createServiceAppointment
);

serviceAppointmentRouter.get(
    "/me",
    requireAuth(),
    getServiceAppointmentsByPatient
);

serviceAppointmentRouter.get(
    "/:id",
    requireAuth(),
    getServiceAppointmentById
);

serviceAppointmentRouter.put(
    "/:id",
    requireAuth(),
    updateServiceAppointment
);

serviceAppointmentRouter.post(
    "/:id/cancel",
    requireAuth(),
    cancelServiceAppointment
);

export default serviceAppointmentRouter;