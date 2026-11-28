const { randomUUID } = require('crypto');
const { Schema, model } = require('mongoose');

const messageSubSchema = new Schema(
  {
    message_id: {
      type: String,
      default: () => randomUUID(),
      required: true,
    },
    role: {
      type: String,
      enum: ['USER', 'ASSISTANT'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    created_at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const managerAiConversationSchema = new Schema(
  {
    manager_id: {
      type: Schema.Types.ObjectId,
      ref: 'Staff',
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: 'محادثة جديدة',
      trim: true,
    },
    messages: {
      type: [messageSubSchema],
      default: [],
    },
    updated_at: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = model('ManagerAiConversation', managerAiConversationSchema);
