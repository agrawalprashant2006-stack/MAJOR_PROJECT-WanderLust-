const express = require("express");
const app = express();
const mongoose = require("mongoose");
const Listing = require("./models/listing.js");
const { CATEGORIES } = require("./models/listing.js");
const Review = require("./models/review.js");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const multer = require("multer");
const fs = require("fs");
const wrapAsync = require("./utils/wrapAsync.js");
const ExpressError = require("./utils/ExpressError.js");

const PORT = process.env.PORT || 8080;
const MONGO_URL = process.env.MONGO_URL || "mongodb://127.0.0.1:27017/wanderlust";

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, "public", "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

// Multer Configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname) || ".jpg";
        cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype && file.mimetype.startsWith("image/")) {
            cb(null, true);
        } else {
            cb(new ExpressError(400, "Only image files are allowed for listing photos."));
        }
    },
});

// Database connection
async function main() {
    await mongoose.connect(MONGO_URL);
}

main()
    .then(() => {
        console.log("Connected to MongoDB (wanderlust)");
    })
    .catch((err) => {
        console.error("MongoDB connection error:", err);
    });

// EJS setup
app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));
app.use(express.static(path.join(__dirname, "public")));

// Global view locals
app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    res.locals.searchQuery = req.query.q || "";
    res.locals.categories = CATEGORIES;
    res.locals.toast = req.query.toast || "";
    next();
});

const CATEGORY_KEYWORDS = {
    Beachfront: /beach|ocean|sea|coast|island|maldives|bali|cancun|mykonos|fiji|surf/i,
    Mountains: /mountain|alps|aspen|banff|ski|slope|verbier|tahoe|highlands/i,
    Cabins: /cabin|chalet|lodge|cottage|rustic|retreat/i,
    "Iconic Cities": /city|downtown|tokyo|new york|amsterdam|boston|miami|los angeles|dubai|florence|charleston/i,
    Castles: /castle|historic|villa|brownstone|canal|tuscany/i,
    "Amazing Pools": /pool|infinity|oasis|phuket|villa|resort/i,
    Camping: /camp|safari|serengeti|lake|nature|montana/i,
    Treehouses: /treehouse|treetop|forest|eco-friendly|costa rica/i,
};

function buildCategoryFilter(category) {
    if (!category || category === "All") return null;
    if (category === "Trending") {
        return { $or: [{ category: "Trending" }, { category: { $exists: false } }] };
    }
    if (category === "Luxury") {
        return {
            $or: [
                { category: "Luxury" },
                { price: { $gte: 2500 } },
                { title: /luxury|penthouse|oasis|castle|island/i },
            ],
        };
    }
    const regex = CATEGORY_KEYWORDS[category];
    if (!regex) return { category };
    return {
        $or: [
            { category },
            {
                $and: [
                    { $or: [{ category: { $exists: false } }, { category: "Trending" }] },
                    { $or: [{ title: regex }, { description: regex }, { location: regex }, { country: regex }] },
                ],
            },
        ],
    };
}

function normalizeListingBody(bodyListing = {}) {
    const data = { ...bodyListing };
    if (typeof data.amenities === "string") {
        data.amenities = [data.amenities];
    } else if (!Array.isArray(data.amenities)) {
        data.amenities = [];
    }
    if (data.price !== undefined && data.price !== "") {
        data.price = Number(data.price);
    }
    if (data.guests !== undefined && data.guests !== "") {
        data.guests = Number(data.guests);
    }
    if (data.bedrooms !== undefined && data.bedrooms !== "") {
        data.bedrooms = Number(data.bedrooms);
    }
    if (data.bathrooms !== undefined && data.bathrooms !== "") {
        data.bathrooms = Number(data.bathrooms);
    }
    return data;
}

function validateObjectId(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ExpressError(404, "We could not find that listing.");
    }
}

// Home Landing Route
app.get(
    "/",
    wrapAsync(async (req, res) => {
        const featuredListings = await Listing.find({}).sort({ createdAt: -1, _id: -1 }).limit(6);
        const totalCount = await Listing.countDocuments({});
        const countries = await Listing.distinct("country");
        res.render("listings/home", {
            featuredListings,
            totalCount,
            countryCount: countries.length,
        });
    })
);

// Index Route (Explore with search, category, price & sort)
app.get(
    "/listings",
    wrapAsync(async (req, res) => {
        const { q = "", category = "All", sort = "featured", maxPrice = "" } = req.query;
        const conditions = [];

        if (q.trim()) {
            const safeRegex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
            conditions.push({
                $or: [
                    { title: safeRegex },
                    { location: safeRegex },
                    { country: safeRegex },
                    { description: safeRegex },
                    { category: safeRegex },
                ],
            });
        }

        const catFilter = buildCategoryFilter(category);
        if (catFilter) {
            conditions.push(catFilter);
        }

        if (maxPrice && !Number.isNaN(Number(maxPrice))) {
            conditions.push({ price: { $lte: Number(maxPrice) } });
        }

        const filter = conditions.length > 0 ? { $and: conditions } : {};

        let sortOption = { createdAt: -1, _id: -1 };
        if (sort === "price_asc") sortOption = { price: 1 };
        else if (sort === "price_desc") sortOption = { price: -1 };

        const allListings = await Listing.find(filter).sort(sortOption).populate("reviews");

        res.render("listings/index", {
            allListings,
            activeCategory: category,
            activeSort: sort,
            activeMaxPrice: maxPrice,
            savedMode: req.query.saved === "1",
            q,
        });
    })
);

// New Route
app.get("/listings/new", (req, res) => {
    res.render("listings/new");
});

// Create Route
app.post(
    "/listings",
    upload.single("image"),
    wrapAsync(async (req, res) => {
        if (!req.body.listing) {
            throw new ExpressError(400, "Please submit valid listing details.");
        }
        const listingData = normalizeListingBody(req.body.listing);
        const imageUrlInput = listingData.image && listingData.image.url ? listingData.image.url.trim() : "";

        if (req.file) {
            listingData.image = {
                filename: req.file.filename,
                url: `/uploads/${req.file.filename}`,
            };
        } else if (imageUrlInput) {
            listingData.image = {
                filename: "listingimage",
                url: imageUrlInput,
            };
        } else {
            delete listingData.image;
        }

        const newListing = new Listing(listingData);
        await newListing.save();
        res.redirect(`/listings/${newListing._id}?toast=${encodeURIComponent("Your stay is now live on WanderLust!")}`);
    })
);

// Show Route
app.get(
    "/listings/:id",
    wrapAsync(async (req, res) => {
        const { id } = req.params;
        validateObjectId(id);
        const listing = await Listing.findById(id).populate({
            path: "reviews",
            options: { sort: { createdAt: -1 } },
        });
        if (!listing) {
            throw new ExpressError(404, "The listing you are looking for does not exist.");
        }

        const relatedListings = await Listing.find({
            _id: { $ne: listing._id },
        })
            .limit(3)
            .sort({ _id: -1 });

        res.render("listings/show", { listing, relatedListings });
    })
);

// Edit Route
app.get(
    "/listings/:id/edit",
    wrapAsync(async (req, res) => {
        const { id } = req.params;
        validateObjectId(id);
        const listing = await Listing.findById(id);
        if (!listing) {
            throw new ExpressError(404, "Cannot edit a listing that does not exist.");
        }
        res.render("listings/edit", { listing });
    })
);

// Update Route
app.put(
    "/listings/:id",
    upload.single("image"),
    wrapAsync(async (req, res) => {
        const { id } = req.params;
        validateObjectId(id);
        if (!req.body.listing) {
            throw new ExpressError(400, "Please submit valid listing details.");
        }

        const existing = await Listing.findById(id);
        if (!existing) {
            throw new ExpressError(404, "Listing not found.");
        }

        const updatedData = normalizeListingBody(req.body.listing);
        const imageUrlInput = updatedData.image && updatedData.image.url ? updatedData.image.url.trim() : "";

        if (req.file) {
            updatedData.image = {
                filename: req.file.filename,
                url: `/uploads/${req.file.filename}`,
            };
        } else if (imageUrlInput) {
            updatedData.image = {
                filename: existing.image && existing.image.filename ? existing.image.filename : "listingimage",
                url: imageUrlInput,
            };
        } else {
            updatedData.image = existing.image;
        }

        await Listing.findByIdAndUpdate(id, updatedData, { runValidators: true });
        res.redirect(`/listings/${id}?toast=${encodeURIComponent("Listing updated successfully.")}`);
    })
);

// Delete Route
app.delete(
    "/listings/:id",
    wrapAsync(async (req, res) => {
        const { id } = req.params;
        validateObjectId(id);
        const deleted = await Listing.findByIdAndDelete(id);
        if (!deleted) {
            throw new ExpressError(404, "Listing not found.");
        }
        res.redirect(`/listings?toast=${encodeURIComponent("Listing deleted.")}`);
    })
);

// Create Review Route
app.post(
    "/listings/:id/reviews",
    wrapAsync(async (req, res) => {
        const { id } = req.params;
        validateObjectId(id);
        const listing = await Listing.findById(id);
        if (!listing) {
            throw new ExpressError(404, "Listing not found.");
        }
        if (!req.body.review || !req.body.review.comment) {
            throw new ExpressError(400, "Please provide a rating and review comment.");
        }
        const review = new Review({
            authorName: req.body.review.authorName && req.body.review.authorName.trim() ? req.body.review.authorName.trim() : "Guest Traveler",
            rating: Number(req.body.review.rating) || 5,
            comment: req.body.review.comment.trim(),
        });
        listing.reviews.push(review);
        await review.save();
        await listing.save();
        res.redirect(`/listings/${id}?toast=${encodeURIComponent("Thanks for sharing your review!")}#reviews`);
    })
);

// Delete Review Route
app.delete(
    "/listings/:id/reviews/:reviewId",
    wrapAsync(async (req, res) => {
        const { id, reviewId } = req.params;
        validateObjectId(id);
        validateObjectId(reviewId);
        await Listing.findByIdAndUpdate(id, { $pull: { reviews: reviewId } });
        await Review.findByIdAndDelete(reviewId);
        res.redirect(`/listings/${id}?toast=${encodeURIComponent("Review removed.")}#reviews`);
    })
);

// Static Info Routes
app.get("/privacy", (req, res) => {
    res.render("pages/privacy");
});

app.get("/terms", (req, res) => {
    res.render("pages/terms");
});

// 404 Catch-all
app.use((req, res, next) => {
    next(new ExpressError(404, "Page not found. The destination you requested doesn't exist."));
});

// Error Handler
app.use((err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    const message = err.message || "Something went wrong on our end.";
    res.status(statusCode).render("error", { statusCode, message });
});

// Server
app.listen(PORT, () => {
    console.log(`WanderLust server is listening on http://localhost:${PORT}`);
});
