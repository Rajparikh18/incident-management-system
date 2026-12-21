import mongoose, { Schema } from 'mongoose';
import { ACTIVITY_LOG_TYPES } from '../constants/enums.js';

const activityLogSchema = new Schema(
  {
    incidentId: {
      type: Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: Object.values(ACTIVITY_LOG_TYPES),
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: () => ({}),
      validate: {
        validator(value) {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
          const hasString = (key) => {
            const field = key.split('.').reduce((current, part) => current?.[part], value);
            return typeof field === 'string' && field.length > 0;
          };
          switch (this.type) {
            case ACTIVITY_LOG_TYPES.INCIDENT_UPDATED:
              return ['title', 'description'].some((key) => hasString(key));
            case ACTIVITY_LOG_TYPES.INCIDENT_CLAIMED:
              return hasString('newAssignee');
            case ACTIVITY_LOG_TYPES.INCIDENT_ASSIGNED:
              return Object.hasOwn(value, 'previousAssignee') && hasString('newAssignee');
            case ACTIVITY_LOG_TYPES.INCIDENT_REASSIGNED:
              return hasString('previousAssignee') && hasString('newAssignee') && hasString('reason');
            case ACTIVITY_LOG_TYPES.STATUS_CHANGED:
            case ACTIVITY_LOG_TYPES.INCIDENT_CLOSED:
              return hasString('previousStatus') && hasString('newStatus');
            case ACTIVITY_LOG_TYPES.SEVERITY_CHANGED:
              return hasString('previousSeverity') && hasString('newSeverity');
            case ACTIVITY_LOG_TYPES.COMMENT_ADDED:
              return hasString('comment');
            case ACTIVITY_LOG_TYPES.INCIDENT_RESOLVED:
              return hasString('previousStatus') && hasString('newStatus') &&
                hasString('rootCause') && hasString('resolutionSummary');
            case ACTIVITY_LOG_TYPES.INCIDENT_REOPENED:
              return hasString('previousStatus') && hasString('newStatus') &&
                (!value.previousResolution || (
                  hasString('previousResolution.rootCause') &&
                  hasString('previousResolution.resolutionSummary')
                ));
            case ACTIVITY_LOG_TYPES.INCIDENT_DELETED:
              return hasString('reason');
            case ACTIVITY_LOG_TYPES.INCIDENT_CREATED:
            case ACTIVITY_LOG_TYPES.INCIDENT_RESTORED:
              return true;
            default:
              return false;
          }
        },
        message: 'Activity metadata does not match its event type.',
      },
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
  }
);

activityLogSchema.index({ incidentId: 1, createdAt: -1 });

const ActivityLog =
  mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema);

export default ActivityLog;
