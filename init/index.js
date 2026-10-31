const express = require("express");
const app = express();

const mongoose = require("mongoose");
const Listing = require("../models/listing.js");

const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");

main()
.then(() => {
console.log("Connected to DB");
})
.catch((err) => {
console.log(err);
});

async function main() {
await mongoose.connect("mongodb://127.0.0.1:27017/wanderlust");
}

// EJS setup
app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));
app.use(express.static(path.join(__dirname, "public")));

// All Listings Route
app.get("/listings", async (req, res) => {
const allListings = await Listing.find({});
res.render("listings/index.ejs", { allListings });
});

// Show Listing Route
app.get("/listings/:id", async (req, res) => {
const { id } = req.params;
const listing = await Listing.findById(id);
res.render("listings/show.ejs", { listing });
});

// Home Route
app.get("/", (req, res) => {
res.send("Welcome to WanderLust!");
});

// Server
app.listen(8080, () => {
console.log("Server is listening on port 8080");
});
