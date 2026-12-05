const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const Review = require("./review.js");

const CATEGORIES = [
    "Trending",
    "Beachfront",
    "Mountains",
    "Cabins",
    "Iconic Cities",
    "Castles",
    "Amazing Pools",
    "Camping",
    "Treehouses",
    "Luxury",
];

const listingSchema = new Schema(
    {
        title: {
            type: String,
            required: [true, "Title is required"],
            trim: true,
        },
        description: {
            type: String,
            required: [true, "Description is required"],
            trim: true,
        },
        image: {
            filename: {
                type: String,
                default: "listingimage",
            },
            url: {
                type: String,
                default:
                    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
            },
        },
        price: {
            type: Number,
            required: [true, "Price is required"],
            min: [0, "Price cannot be negative"],
        },
        location: {
            type: String,
            required: [true, "Location is required"],
            trim: true,
        },
        country: {
            type: String,
            required: [true, "Country is required"],
            trim: true,
        },
        category: {
            type: String,
            enum: CATEGORIES,
            default: "Trending",
        },
        guests: {
            type: Number,
            default: 2,
            min: 1,
        },
        bedrooms: {
            type: Number,
            default: 1,
            min: 1,
        },
        bathrooms: {
            type: Number,
            default: 1,
            min: 1,
        },
        amenities: {
            type: [String],
            default: ["Fast Wi-Fi", "Air Conditioning", "Self Check-in", "Free Parking"],
        },
        reviews: [
            {
                type: Schema.Types.ObjectId,
                ref: "Review",
            },
        ],
    },
    { timestamps: true }
);

// Clean up associated reviews when a listing is deleted via findOneAndDelete
listingSchema.post("findOneAndDelete", async (listing) => {
    if (listing && listing.reviews && listing.reviews.length) {
        await Review.deleteMany({ _id: { $in: listing.reviews } });
    }
});

const Listing = mongoose.model("Listing", listingSchema);
module.exports = Listing;
module.exports.CATEGORIES = CATEGORIES;
