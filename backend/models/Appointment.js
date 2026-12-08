
import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
    {
        owner: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        createdBy: {
            type: String,
            default: null,
            index: true,
            trim: true,
        },
        patientName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 100,
        },
        mobile: {
            type: String,
            required: true,
            trim: true,
            match: [
                /^[0-9+\-\s()]{7,20}$/,
                "Please enter a valid mobile number",
            ],
        },
        age: {
            type: Number,
            default: null,
            min: 0,
            max: 150,
        },
        gender: {
            type: String,
            default: "",
            trim: true,
            enum: ["", "Male", "Female", "Other"],
        },
        doctorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Doctor",
            required: true,
            index: true,
        },
        doctorName: {
            type: String,
            default: "",
            trim: true,
        },
        speciality: {
            type: String,
            default: "",
            trim: true,
        },
        doctorImage: {
            url: {
                type: String,
                default: "",
                trim: true,
            },
            publicId: {
                type: String,
                default: "",
                trim: true,
            },
        },
        date: {
            type: String,
            required: true,
            trim: true,
            match: [
                /^\d{4}-\d{2}-\d{2}$/,
                "Date must be in YYYY-MM-DD format",
            ],
        },
        time: {
            type: String,
            required: true,
            trim: true,
            match: [
                /^(?:[01]\d|2[0-3]):[0-5]\d$/,
                "Time must be in HH:mm format",
            ],
        },
        fees: {
            type: Number,
            required: true,
            min: 0,
            default: 0,
        },
        status: {
            type: String,
            enum: [
                "Pending",
                "Confirmed",
                "Completed",
                "Canceled",
                "Rescheduled",
            ],
            default: "Pending",
            index: true,
        },
        rescheduledTo: {
            date: {
                type: String,
                default: null,
                match: [
                    /^\d{4}-\d{2}-\d{2}$/,
                    "Invalid rescheduled date format",
                ],
            },
            time: {
                type: String,
                default: null,
                match: [
                    /^(?:[01]\d|2[0-3]):[0-5]\d$/,
                    "Invalid rescheduled time format",
                ],
            },
        },
        payment: {
            method: {
                type: String,
                enum: ["Cash", "Online"],
                default: "Cash",
            },
            status: {
                type: String,
                enum: ["Pending", "Paid", "Failed", "Refunded"],
                default: "Pending",
            },
            amount: {
                type: Number,
                default: 0,
                min: 0,
            },
            providerId: {
                type: String,
                default: "",
                trim: true,
            },
            meta: {
                type: mongoose.Schema.Types.Mixed,
                default: () => ({}),
            },
        },
        sessionId: {
            type: String,
            default: null,
            index: true,
        },
        paidAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

const Appointment =
    mongoose.models.Appointment ||
    mongoose.model("Appointment", appointmentSchema);

export default Appointment;
