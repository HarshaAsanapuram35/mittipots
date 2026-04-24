require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const Razorpay = require("razorpay");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

/* ================== MONGODB ================== */
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.error("MongoDB connection error:", err));

/* ================== MODEL ================== */
const Order = mongoose.model("Order", {
  items: Array,
  amount: Number,
  status: { type: String, default: "Order Placed" },
  paymentId: String,
  createdAt: { type: Date, default: Date.now }
});

/* ================== RAZORPAY ================== */
const razorpay = new Razorpay({
  key_id: process.env.KEY_ID,
  key_secret: process.env.KEY_SECRET
});

/* ================== AUTH ================== */
function auth(req, res, next) {
  const token = req.headers.authorization;
  if (!token) return res.sendStatus(401);

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.sendStatus(403);
  }
}

/* ================== TEST ROUTE ================== */
app.get("/", (req, res) => {
  res.send("MittiPots server is running 🚀");
});

/* ================== LOGIN ================== */
app.post("/login", (req, res) => {
  if (req.body.email === "admin@mitti.com" && req.body.password === "123") {
    return res.json({
      token: jwt.sign({ role: "admin" }, process.env.JWT_SECRET)
    });
  }
  res.status(401).send("Invalid credentials");
});

/* ================== CREATE ORDER ================== */
app.post("/create-order", async (req, res) => {
  try {
    const order = await razorpay.orders.create({
      amount: req.body.amount * 100,
      currency: "INR"
    });
    res.json(order);
  } catch (err) {
    console.error(err);
    res.status(500).send("Error creating order");
  }
});

/* ================== VERIFY PAYMENT ================== */
app.post("/verify", async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    cart,
    amount
  } = req.body;

  const body = razorpay_order_id + "|" + razorpay_payment_id;

  const expected = crypto
    .createHmac("sha256", process.env.KEY_SECRET)
    .update(body)
    .digest("hex");

  if (expected === razorpay_signature) {
    await Order.create({
      items: cart,
      amount,
      paymentId: razorpay_payment_id
    });
    res.json({ success: true });
  } else {
    res.status(400).send("Payment verification failed");
  }
});

/* ================== GET ORDERS ================== */
app.get("/orders", auth, async (req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 });
  res.json(orders);
});

/* ================== UPDATE ORDER ================== */
app.put("/orders/:id", auth, async (req, res) => {
  const updated = await Order.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status },
    { new: true }
  );
  res.json(updated);
});

/* ================== PORT FIX ================== */
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log("MittiPots Server running on port " + PORT);
});
