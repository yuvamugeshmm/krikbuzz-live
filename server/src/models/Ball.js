const mongoose = require('mongoose');

const scoreSnapshotSchema = new mongoose.Schema(
  {
    battingTeam: String,
    bowlingTeam: String,
    innings: Number,
    totalRuns: Number,
    wickets: Number,
    legalBalls: Number,
    overs: String,
    runRate: Number,
    target: { type: Number, default: null },
    status: String,
    loopNumber: Number,
    currentStriker: String,
    strikerRuns: Number,
    strikerBalls: Number,
    currentNonStriker: String,
    nonStrikerRuns: Number,
    nonStrikerBalls: Number,
    currentBowler: String,
    winningTeam: { type: String, default: null },
    resultSummary: { type: String, default: null },
  },
  { _id: false }
);

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      index: true,
    },
    innings: {
      type: Number,
      required: true,
    },
    seq: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    loopNumber: {
      type: Number,
      required: true,
      default: 1,
    },
    overNumber: {
      type: Number,
      required: true,
    },
    ballNumber: {
      type: Number,
      required: true,
    },
    batter: {
      type: String,
      required: true,
      trim: true,
    },
    bowler: {
      type: String,
      required: true,
      trim: true,
    },
    runs: {
      type: Number,
      default: 0,
      required: true,
    },
    extras: {
      type: Number,
      default: 0,
      required: true,
    },
    extraType: {
      type: String,
      enum: [null, 'wide', 'noball', 'bye', 'legbye'],
      default: null,
    },
    totalRuns: {
      type: Number,
      required: true,
    },
    isLegal: {
      type: Boolean,
      required: true,
    },
    isWicket: {
      type: Boolean,
      default: false,
      required: true,
    },
    wicketType: {
      type: String,
      default: null,
    },
    commentary: {
      type: String,
      required: true,
      trim: true,
    },
    commentarySource: {
      type: String,
      enum: ['initial', 'gemini', 'template'],
      default: 'initial',
    },
    aiCommentaryDone: {
      type: Boolean,
      default: false,
    },
    scoreAfter: {
      type: scoreSnapshotSchema,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Fast ordered replay queries: GET /api/matches/:id/balls?since=<seq>
ballSchema.index({ matchId: 1, seq: 1 });

module.exports = mongoose.model('Ball', ballSchema);
