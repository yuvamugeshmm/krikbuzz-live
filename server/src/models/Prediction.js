const mongoose = require('mongoose');

const ALLOWED_BUCKETS = ['0-5', '6-10', '11+'];

const predictionSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    loopNumber: {
      type: Number,
      default: 1,
      required: true,
    },
    innings: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    over: {
      type: Number,
      required: true,
      min: 1,
    },
    bucket: {
      type: String,
      enum: ALLOWED_BUCKETS,
      required: true,
    },
    points: {
      type: Number,
      default: 0,
      required: true,
    },
    actualRuns: {
      type: Number,
      default: null,
    },
    result: {
      type: String,
      enum: ['pending', 'exact', 'neighbour', 'incorrect'],
      default: 'pending',
      required: true,
    },
    isScored: {
      type: Boolean,
      default: false,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    scoredAt: {
      type: Date,
      default: null,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        ret.userId = String(ret.userId);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Unique compound index prevents duplicate predictions per user, match, innings, over, and loop.
predictionSchema.index(
  { matchId: 1, innings: 1, over: 1, userId: 1, loopNumber: 1 },
  { unique: true }
);

// Fast over-completion scoring lookup.
predictionSchema.index({ matchId: 1, loopNumber: 1, innings: 1, over: 1, isScored: 1 });

module.exports = mongoose.model('Prediction', predictionSchema);
module.exports.ALLOWED_BUCKETS = ALLOWED_BUCKETS;
