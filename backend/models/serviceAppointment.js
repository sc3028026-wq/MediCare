
import mongoose from "mongoose";

const serviceAppointmentSchema = new mongoose.Schema(
    {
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
        },

        mobile: {
            type: String,
            required: true,
            trim: true,
        },

        age: {
            type: Number,
            min: 0,
        },

        gender: {
            type: String,
            enum: ["Male", "Female", "Other", ""],
            default: "",
        },

        serviceId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Service",
            required: true,
            index: true,
        },

        serviceName: {
            type: String,
            required: true,
            trim: true,
        },

        serviceImage: {
            url: {
                type: String,
                default: "",
            },
            publicId: {
                type: String,
                default: "",
            },
        },

        fees: {
            type: Number,
            required: true,
            min: 0,
        },

        date: {
            type: String,
            required: true,
            index: true,
        },

        hour: {
            type: Number,
            required: true,
            min: 1,
            max: 12,
        },

        minute: {
            type: Number,
            required: true,
            min: 0,
            max: 59,
        },

        ampm: {
            type: String,
            enum: ["AM", "PM"],
            required: true,
        },

        status: {
            type: String,
            enum: [
                "Pending",
                "Confirmed",
                "Rescheduled",
                "Completed",
                "Canceled",
            ],
            default: "Pending",
            index: true,
        },

        rescheduledTo: {
            date: {
                type: String,
                default: null,
            },
            hour: {
                type: Number,
                min: 1,
                max: 12,
                default: null,
            },
            minute: {
                type: Number,
                min: 0,
                max: 59,
                default: null,
            },
            ampm: {
                type: String,
                enum: ["AM", "PM", null],
                default: null,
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
                index: true,
            },

            amount: {
                type: Number,
                required: true,
                min: 0,
            },

            providerId: {
                type: String,
                default: "",
                trim: true,
            },

            paidAt: {
                type: Date,
                default: null,
            },

            sessionId: {
                type: String,
                default: "",
                index: true,
            },

            meta: {
                type: mongoose.Schema.Types.Mixed,
                default: () => ({}),
            },
        },
    },
    {
        timestamps: true,
    }
);

// Indexes
serviceAppointmentSchema.index({ date: 1, status: 1 });
serviceAppointmentSchema.index({ serviceId: 1 });
serviceAppointmentSchema.index({ "payment.sessionId": 1 });

const ServiceAppointment =
    mongoose.models.ServiceAppointment ||
    mongoose.model("ServiceAppointment", serviceAppointmentSchema);

export default ServiceAppointment;