const express = require("express");
const bcrypt = require("bcryptjs"); // password hashing/verification
const jwt = require("jsonwebtoken"); // signing auth tokens
const User = require("../models/user"); 


const router = express.Router(); 

router.post("/register", async (req, res, next) => {
  try {
    const { email, password, role } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: "email and password required" });

    const passwordHash = await bcrypt.hash(password, 10);
    const safeRole = role === "admin" ? "admin" : "reviewer";
    const user = await User.create({ email, passwordHash, role: safeRole });
    res.status(201).json({ id: user._id, email: user.email, role: user.role });
  } catch (err) {
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const user = await User.findOne({ email: String(email || "").toLowerCase() });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const ok = await bcrypt.compare(password || "", user.passwordHash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { sub: String(user._id), email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "12h" }
    );
    res.json({ token, user: { email: user.email, role: user.role } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
