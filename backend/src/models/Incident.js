import mongoose, { Schema } from 'mongoose';
import {
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  SERVICE_TYPES,
} from '../constants/enums.js';

const incidentSchema = new Schema(
  {
    incidentId: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    reportedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    serviceType: {
      type: String,
      enum: Object.values(SERVICE_TYPES),
      required: true,
    },
    serviceId: {
      type: Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
      required() {
        return this.serviceType === SERVICE_TYPES.REGISTERED;
      },
      validate: {
        validator(value) {
          return (
            this.serviceType !== SERVICE_TYPES.UNREGISTERED ||
            value === null ||
            value === undefined
          );
        },
        message: 'serviceId must be null for an unregistered service.',
      },
    },
    customServiceName: {
      type: String,
      trim: true,
      default: null,
      required() {
        return this.serviceType === SERVICE_TYPES.UNREGISTERED;
      },
      validate: {
        validator(value) {
          return this.serviceType !== SERVICE_TYPES.REGISTERED || value === null;
        },
        message: 'customServiceName must be null for a registered service.',
      },
    },
    severity: {
      type: String,
      enum: Object.values(INCIDENT_SEVERITIES),
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(INCIDENT_STATUSES),
      required: true,
      default: INCIDENT_STATUSES.OPEN,
    },
    version: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Version must be an integer.',
      },
    },
    rootCause: {
      type: String,
      default: null,
    },
    resolutionSummary: {
      type: String,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    deletionReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

incidentSchema.index({ incidentId: 1 }, { unique: true });
incidentSchema.index({ deletedAt: 1, status: 1, severity: 1 });
incidentSchema.index({ assignedTo: 1, deletedAt: 1 });
incidentSchema.index({ deletedAt: 1, createdAt: -1 });

const Incident = mongoose.models.Incident || mongoose.model('Incident', incidentSchema);

export default Incident;
