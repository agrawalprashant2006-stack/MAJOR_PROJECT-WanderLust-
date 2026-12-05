const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const reviewSchema = new Schema({
    authorName: {
        type: String,
        trim: true,
        default: "Traveler",
    },
    comment: {
        type: String,
        required: [true, "Review comment is required"],
        trim: true,
    },
    rating: {
        type: Number,
        min: 1,
        max: 5,
        required: [true, "Rating is required"],
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

module.exports = mongoose.model("Review", reviewSchema);
