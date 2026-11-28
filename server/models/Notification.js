import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', default: null },
    issuePublicId: { type: String, default: '' },
    message: { type: String, required: true },
    deliveryKey: { type: String, select: false },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ deliveryKey: 1 }, {
  unique: true,
  partialFilterExpression: { deliveryKey: { $type: 'string' } },
});

export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
