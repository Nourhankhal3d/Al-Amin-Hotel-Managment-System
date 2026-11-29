// Manager AI Recommendations Model
const { Schema, model } = require('mongoose');

const recommendationSchema = new Schema(
  {
    category: {
      type: String,
      enum: ['HOUSEKEEPING', 'MAINTENANCE', 'FRONT_DESK', 'FINANCE', 'GUEST_SATISFACTION', 'ROOM_MANAGEMENT'],
      required: true,
      index: true,
    },
    priority: {
      type: String,
      enum: ['HIGH', 'MEDIUM', 'LOW'],
      default: 'MEDIUM',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    expected_benefit: {
      type: String,
      required: true,
      trim: true,
    },
    supporting_stats: {
      type: [String],
      default: [],
    },
    suggested_actions: {
      type: [String],
      default: [],
    },
    review_status: {
      type: String,
      enum: ['NEW', 'REVIEWED', 'LATER'],
      default: 'NEW',
      index: true,
    },
    manager_notes: {
      type: String,
      default: null,
      trim: true,
    },
    language: {
      type: String,
      enum: ['ar', 'en'],
      default: 'ar',
    },
    generated_at: {
      type: Date,
      default: Date.now,
      index: true,
    },
    reviewed_at: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Index for fetching latest recommendations by language
recommendationSchema.index({ generated_at: -1, language: 1 });

module.exports = model('ManagerAiRecommendation', recommendationSchema);
